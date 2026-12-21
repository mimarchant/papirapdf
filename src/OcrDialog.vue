<script setup lang="ts">
import { t, language } from "./i18n";
import { ref, onUnmounted, shallowRef } from "vue";
import { X, Download, FileSearch, ScanText, Check } from "@lucide/vue";
import type { createWorker } from "tesseract.js";
import workerUrl from "tesseract.js/dist/worker.min.js?url";
import coreUrl from "tesseract.js-core/tesseract-core-lstm.wasm.js?url";
import spanish from "@tesseract.js-data/spa/4.0.0_best_int/spa.traineddata.gz?url";
import { downloadFile, wordType } from "./download";
import { engine } from "./engine";
import { useDocument } from "./document";
import { defaults, message } from "./model";

const doc = useDocument(),
  dialog = ref<HTMLDialogElement>();
const all = ref(false),
  status = ref(""),
  error = ref(""),
  result = ref("");
const progress = ref(0),
  current = ref(0),
  added = ref(0),
  empty = ref(0);
const output = shallowRef<Uint8Array<ArrayBuffer>>();
type Worker = Awaited<ReturnType<typeof createWorker>>;
let job = 0;
let worker: Worker | undefined, loading: AbortController | undefined;
function stop() {
  const id = job++;
  loading?.abort();
  loading = undefined;
  void worker?.terminate();
  worker = undefined;
  if (all.value && status.value) void engine.closeSearchable(id);
  status.value = "";
  error.value = "";
}
function clear() {
  stop();
  output.value = undefined;
  result.value = "";
}
onUnmounted(clear);
function open(whole = false) {
  clear();
  all.value = whole;
  dialog.value?.showModal();
  if (!whole) void run();
}
function select(whole: boolean) {
  if (whole === all.value) return;
  stop();
  all.value = whole;
  if (!whole && !result.value) void run();
}
defineExpose({ open });

async function loadWorker(id: number, signal: AbortSignal) {
  async function asset(url: string) {
    const response = await fetch(url, { signal });
    if (!response.ok)
      throw Error(
        "No se pudo descargar el reconocimiento de texto. Vuelve a intentarlo.",
      );
    return response.arrayBuffer();
  }
  // Tesseract 7 loads binary language data, then expects only the name on initialize.
  const normalizeLanguage = `self.addEventListener('message', ({ data }) => {
   if (data.action === 'initialize') data.payload.langs = 'spa'
 })`;
  const [{ createWorker, OEM }, coreCode, workerCode, model] =
    await Promise.all([
      import("tesseract.js"),
      asset(coreUrl),
      asset(workerUrl),
      asset(spanish),
    ]);
  signal.throwIfAborted();
  const workerPath = URL.createObjectURL(
    new Blob([normalizeLanguage, "\n;", coreCode, "\n;", workerCode], {
      type: "text/javascript",
    }),
  );
  try {
    return await createWorker(
      [{ code: "spa", data: new Uint8Array(model) }],
      OEM.LSTM_ONLY,
      {
        workerPath,
        workerBlobURL: false,
        cacheMethod: "none",
        logger: (event) => {
          if (id === job && event.status === "recognizing text")
            progress.value = Math.round(100 * event.progress);
        },
        errorHandler: (err) => {
          if (id === job) error.value = message(err);
        },
      },
    );
  } finally {
    URL.revokeObjectURL(workerPath);
  }
}
async function run() {
  if (status.value) return;
  const id = ++job,
    whole = all.value;
  const controller = (loading = new AbortController());
  error.value = "";
  progress.value = current.value = added.value = empty.value = 0;
  let task: Worker | undefined;
  try {
    status.value = "Cargando el reconocimiento en español…";
    task = await loadWorker(id, controller.signal);
    if (id !== job) return;
    worker = task;
    status.value = "Reconociendo texto";
    if (!whole) {
      const png = await engine.export(
        [doc.sources[doc.page.source]],
        [{ ...doc.page, source: 0 }],
        defaults,
        true,
      );
      if (id !== job) return;
      const recognized = await task.recognize(png.buffer);
      if (id !== job) return;
      result.value = recognized.data.text.trim();
      if (!result.value)
        error.value =
          "No se detectó texto. Prueba con otra página o gírala antes de repetir.";
      return;
    }
    await engine.beginSearchable(id, doc.sources, doc.pages);
    for (let i = 0; i < doc.pages.length; i++) {
      if (id !== job) return;
      current.value = i + 1;
      progress.value = 0;
      const png = await engine.renderSearchable(id, i);
      if (id !== job) return;
      if (!png) continue;
      const { data } = await task.recognize(png.buffer, {}, { tsv: true });
      if (id !== job) return;
      const kind = await engine.applySearchable(id, i, data.tsv ?? "");
      if (id !== job) return;
      if (kind === "added") added.value++;
      if (kind === "empty") empty.value++;
    }
    if (id !== job) return;
    status.value = "Preparando PDF…";
    const file = await engine.finishSearchable(id);
    if (id === job) output.value = file;
  } catch (e) {
    if (id === job) error.value = message(e);
  } finally {
    controller.abort();
    if (whole) void engine.closeSearchable(id);
    if (task) void task.terminate();
    if (id === job) {
      loading = worker = undefined;
      status.value = "";
    }
  }
}
function filename() {
  return doc.title.replace(/\.pdf$/i, "");
}
async function saveWord() {
  const id = job;
  const name = filename() + "-OCR-" + (doc.index + 1) + ".docx";
  try {
    const bytes = await engine.wordFromText(result.value);
    if (job === id) downloadFile(bytes, name, wordType);
  } catch (e) {
    if (job === id) error.value = message(e);
  }
}
function saveText() {
  downloadFile(
    new TextEncoder().encode(result.value),
    filename() +
      (language.value === "en" ? "-page-" : "-pagina-") +
      (doc.index + 1) +
      ".txt",
    "text/plain;charset=utf-8",
  );
}
function savePdf() {
  if (output.value)
    downloadFile(output.value, filename() + "-OCR.pdf", "application/pdf");
}
</script>
<template>
  <dialog ref="dialog" aria-labelledby="ocr-title" @close="clear">
    <div class="heading">
      <h2 id="ocr-title">{{ t("Reconocimiento de texto") }}</h2>
      <button
        :title="t('Cerrar')"
        :aria-label="t('Cerrar')"
        @click="dialog?.close()"
      >
        <X />
      </button>
    </div>
    <div class="modes">
      <button
        :aria-pressed="!all"
        @click="select(false)"
        :disabled="all && !!status"
      >
        <ScanText />{{ t("Página") }} {{ doc.index + 1 }}
      </button>
      <button :aria-pressed="all" @click="select(true)">
        <FileSearch />{{ t("PDF completo") }}
      </button>
    </div>
    <p v-if="!all">
      {{
        t(
          "Reconocimiento local en español. Revisa el resultado antes de copiarlo o guardarlo.",
        )
      }}
    </p>
    <p v-else-if="!output">
      {{
        t(
          "Busca y copia texto en todas las páginas. Papira conserva el aspecto del PDF y reconoce el español en este dispositivo.",
        )
      }}
    </p>
    <p v-if="error" class="error" role="status">{{ t(error) }}</p>
    <div v-if="status">
      <p role="status">
        {{ t(status)
        }}<template v-if="status === 'Reconociendo texto'">
          ·
          <template v-if="all"
            >{{ current }} / {{ doc.pages.length }} · </template
          >{{ progress }} %</template
        >
      </p>
      <progress
        v-if="status === 'Reconociendo texto'"
        :aria-label="t(status)"
        :max="all ? doc.pages.length : 1"
        :value="(all ? Math.max(0, current - 1) : 0) + progress / 100"
      />
      <button class="border cancel" @click="all ? stop() : dialog?.close()">
        {{ t("Cancelar") }}
      </button>
    </div>
    <template v-else-if="all">
      <template v-if="output">
        <h3><Check />{{ t("PDF preparado") }}</h3>
        <dl>
          <dt>{{ t("Páginas con texto añadido") }}</dt>
          <dd>{{ added }}</dd>
          <dt>{{ t("Ya tenían texto") }}</dt>
          <dd>{{ doc.pages.length - added - empty }}</dd>
          <dt>{{ t("Sin texto detectado") }}</dt>
          <dd>{{ empty }}</dd>
        </dl>
        <p>
          {{
            t(
              "El reconocimiento puede contener errores. Revisa el PDF antes de compartirlo.",
            )
          }}
        </p>
        <button class="primary" @click="savePdf">
          <Download />{{ t("Descargar PDF") }}
        </button>
      </template>
      <template v-else>
        <p class="note">
          {{
            t(
              "La copia incluye las ediciones del PDF. Las correcciones del cuadro de texto solo se guardan en TXT o Word.",
            )
          }}
        </p>
        <button class="primary" @click="run">
          <FileSearch />{{ t("Crear PDF con texto") }} ({{ doc.pages.length }})
        </button>
      </template>
    </template>
    <template v-else-if="result || !error">
      <textarea
        :aria-label="t('Texto reconocido')"
        v-model="result"
        rows="10"
      />
      <div class="actions">
        <button :disabled="!result.trim()" @click="saveText" class="border">
          <Download />{{ t("Guardar TXT") }}
        </button>
        <button :disabled="!result.trim()" @click="saveWord" class="primary">
          <Download />{{ t("Guardar Word") }}
        </button>
      </div>
    </template>
    <button v-else class="border cancel" @click="run">
      {{ t("Reintentar") }}
    </button>
  </dialog>
</template>
<style scoped>
.modes {
  display: flex;
  background: var(--base);
  border: 1px solid var(--line);
  border-radius: 12px;
  gap: 4px;
  padding: 4px;
  margin-top: 14px;
}
.modes button {
  flex: 1;
  padding: 9px 4px;
  font-size: 13px;
}
.note {
  border-left: 3px solid var(--hot);
  padding-left: 12px;
  font-size: 13px;
}
dl {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 10px;
  color: var(--muted);
}
dd {
  font-weight: 700;
  color: var(--txt);
}
h3 {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 20px 0 12px;
}
h3 svg {
  color: var(--accent);
}
progress {
  width: 100%;
  accent-color: var(--accent);
}
.cancel {
  margin-top: 14px;
  width: 100%;
}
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
@media (max-width: 380px) {
  dialog {
    padding: 16px;
  }
  .modes button {
    gap: 4px;
    font-size: 12px;
  }
}
</style>
