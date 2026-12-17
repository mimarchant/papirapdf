<script setup lang="ts">
import { ref, onUnmounted } from "vue";
import { X, Download } from "@lucide/vue";
import { createWorker, OEM } from "tesseract.js";
import workerCode from "tesseract.js/dist/worker.min.js?raw";
import coreCode from "tesseract.js-core/tesseract-core-lstm.wasm.js?raw";
import spanish from "@tesseract.js-data/spa/4.0.0_best_int/spa.traineddata.gz?url";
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
function stop() {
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
  status.value = "Preparando la página…";
  const script = (code: string) =>
    URL.createObjectURL(new Blob([code], { type: "text/javascript" }));
  // Tesseract 7 expects binary language data for loadLanguage, but the
  // language name alone for initialize. Normalize just that worker message.
  const normalizeLanguage = `self.addEventListener('message', ({ data }) => {
   if (data.action === 'initialize') data.payload.langs = 'spa'
 })`;
  const workerPath = script(
    [normalizeLanguage, coreCode, workerCode].join("\n;"),
  );
  let task: typeof worker;
  try {
    const png = await engine.export(
      [doc.sources[doc.page.source]],
      [{ ...doc.page, source: 0 }],
      defaults,
      true,
    );
    if (id !== job) return;
    const data = new Uint8Array(await (await fetch(spanish)).arrayBuffer());
    if (id !== job) return;
    status.value = "Cargando el modelo en español…";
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
    URL.revokeObjectURL(workerPath);
    if (task) await task.terminate();
    if (id === job) {
      worker = undefined;
      status.value = "";
    }
  }
}
function save() {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([result.value], { type: "text/plain;charset=utf-8" }),
  );
  a.download =
    doc.title.replace(/\.pdf$/i, "") + "-pagina-" + (doc.index + 1) + ".txt";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
defineExpose({ open });
</script>
<template>
  <dialog ref="dialog" @close="stop">
    <div class="heading">
      <h2>Texto de la página {{ doc.index + 1 }}</h2>
      <button title="Cerrar" @click="dialog?.close()"><X /></button>
    </div>
    <p>
      Reconocimiento local en español. Revisa el resultado antes de copiarlo o
      guardarlo.
    </p>
    <p v-if="error" class="error">{{ error }}</p>
    <p v-else-if="status" role="status">{{ status }}</p>
    <template v-else>
      <textarea
        aria-label="Texto reconocido"
        v-model="result"
        rows="11"
      /><button :disabled="!result.trim()" @click="save" class="primary">
        <Download />Guardar TXT
      </button></template
    >
  </dialog>
</template>
<style scoped>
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
