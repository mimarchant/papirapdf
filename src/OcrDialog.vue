<script setup lang="ts">
import { t, language } from "./i18n";
import { ref, onUnmounted } from "vue";
import { X, Download } from "@lucide/vue";
import type { createWorker } from "tesseract.js";
import workerUrl from "tesseract.js/dist/worker.min.js?url";
import coreUrl from "tesseract.js-core/tesseract-core-lstm.wasm.js?url";
import spanish from "@tesseract.js-data/spa/4.0.0_best_int/spa.traineddata.gz?url";
import { downloadFile, wordType } from "./download";
import { engine } from "./engine";
import { useDocument } from "./document";
import { defaults, message } from "./model";
const doc = useDocument(),
  dialog = ref<HTMLDialogElement>(),
  status = ref(""),
  result = ref(""),
  error = ref("");
let job = 0;
let worker: Awaited<ReturnType<typeof createWorker>> | undefined;
let loading: AbortController | undefined;
function stop() {
  loading?.abort();
  job++;
  void worker?.terminate();
  worker = undefined;
}
onUnmounted(stop);
async function open() {
  dialog.value?.showModal();
  const id = ++job;
  result.value = "";
  error.value = "";
  const controller = (loading = new AbortController());
  async function asset(url: string) {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok)
      throw Error(
        "No se pudo descargar el reconocimiento de texto. Vuelve a intentarlo.",
      );
    return response.arrayBuffer();
  }
  // Tesseract 7 expects binary language data for loadLanguage, but the
  // language name alone for initialize. Normalize just that worker message.
  const normalizeLanguage = `self.addEventListener('message', ({ data }) => {
   if (data.action === 'initialize') data.payload.langs = 'spa'
 })`;
  let workerPath: string | undefined;
  let task: typeof worker;
  try {
    status.value = "Cargando el reconocimiento en español…";
    const [{ createWorker, OEM }, coreCode, workerCode, language, png] =
      await Promise.all([
        import("tesseract.js"),
        asset(coreUrl),
        asset(workerUrl),
        asset(spanish),
        engine.export(
          [doc.sources[doc.page.source]],
          [{ ...doc.page, source: 0 }],
          defaults,
          true,
        ),
      ]);
    if (id !== job) return;
    const data = new Uint8Array(language);
    workerPath = URL.createObjectURL(
      new Blob([normalizeLanguage, "\n;", coreCode, "\n;", workerCode], {
        type: "text/javascript",
      }),
    );
    task = await createWorker([{ code: "spa", data }], OEM.LSTM_ONLY, {
      workerPath,
      workerBlobURL: false,
      cacheMethod: "none",
      logger: (event) => {
        if (id === job && event.status === "recognizing text")
          status.value =
            "Reconociendo texto · " + Math.round(event.progress * 100) + " %";
      },
      errorHandler: (err) => {
        if (id === job) error.value = message(err);
      },
    });
    if (id !== job) return;
    worker = task;
    const recognized = await task.recognize(png.buffer);
    if (id !== job) return;
    result.value = recognized.data.text.trim();
    if (!result.value)
      error.value =
        "No se detectó texto. Prueba con otra página o gírala antes de repetir.";
  } catch (e) {
    if (id === job) error.value = message(e);
  } finally {
    controller.abort();
    if (workerPath) URL.revokeObjectURL(workerPath);
    if (task) await task.terminate();
    if (id === job) {
      loading = undefined;
      worker = undefined;
      status.value = "";
    }
  }
}
async function saveWord() {
  const id = job;
  const file =
    doc.title.replace(/\.pdf$/i, "") + "-OCR-" + (doc.index + 1) + ".docx";
  try {
    const bytes = await engine.wordFromText(result.value);
    if (job === id) downloadFile(bytes, file, wordType);
  } catch (e) {
    if (job === id) error.value = message(e);
  }
}
function save() {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([result.value], { type: "text/plain;charset=utf-8" }),
  );
  a.download =
    doc.title.replace(/\.pdf$/i, "") +
    (language.value === "en" ? "-page-" : "-pagina-") +
    (doc.index + 1) +
    ".txt";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
defineExpose({ open });
</script>
<template>
  <dialog ref="dialog" @close="stop">
    <div class="heading">
      <h2>{{ t("Texto de la página") }} {{ doc.index + 1 }}</h2>
      <button :title="t('Cerrar')" @click="dialog?.close()"><X /></button>
    </div>
    <p>
      {{
        t(
          "Reconocimiento local en español. Revisa el resultado antes de copiarlo o guardarlo.",
        )
      }}
    </p>
    <p v-if="error" class="error">{{ t(error) }}</p>
    <p v-if="status" role="status">{{ t(status) }}</p>
    <template v-else-if="result || !error">
      <textarea
        :aria-label="t('Texto reconocido')"
        v-model="result"
        rows="11"
      />
      <div class="actions">
        <button :disabled="!result.trim()" @click="save" class="border">
          <Download />{{ t("Guardar TXT") }}</button
        ><button :disabled="!result.trim()" @click="saveWord" class="primary">
          <Download />{{ t("Guardar Word") }}
        </button>
      </div></template
    >
  </dialog>
</template>
<style scoped>
.actions {
  flex-wrap: wrap;
  margin-top: 12px;
}
.actions button {
  flex: 1 0 auto;
  width: auto;
  margin-top: 0;
}
textarea {
  width: 100%;
  padding: 12px;
  border-radius: 8px;
  line-height: 1.5;
  background: var(--base);
  border: 1px solid var(--line);
  resize: vertical;
}
</style>
