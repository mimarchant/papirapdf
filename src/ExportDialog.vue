<script setup lang="ts">
import { t, language } from "./i18n";
import { computed, ref, watch } from "vue";
import { X, Download, LockKeyhole } from "@lucide/vue";
import { defaults, encode, message } from "./model";
import { useDocument } from "./document";
import { downloadFile, wordType } from "./download";
import { engine } from "./engine";
const emit = defineEmits<{ downloadStarted: []; searchable: [] }>();
const doc = useDocument();
const exporting = ref<HTMLDialogElement>();
const range = ref(""),
  mode = ref("all"),
  rangeError = ref(""),
  saving = ref(false);
const watermarkField = ref<HTMLInputElement>(),
  compressionField = ref<HTMLSelectElement>();
const settings = ref({ ...defaults });
const protect = ref(false),
  password = ref(""),
  confirmation = ref("");
const pdf = computed(() => mode.value === "all" || mode.value === "range");
function clearSecrets() {
  password.value = confirmation.value = "";
}
watch(protect, clearSecrets);
watch(mode, () => {
  rangeError.value = "";
  if (!pdf.value) protect.value = false;
});
function open(value = "all") {
  clearSecrets();
  mode.value = ["range", "png", "word"].includes(value) ? value : "all";
  protect.value = value === "protect";
  range.value = String(doc.index + 1);
  rangeError.value = "";
  settings.value = { ...defaults, numbering: value === "number" };
  exporting.value?.showModal();
  exporting.value?.scrollTo(0, 0);
  if (value === "watermark") watermarkField.value?.focus();
  if (value === "compress") compressionField.value?.focus();
}
defineExpose({ open });
async function download() {
  if (saving.value) return;
  if (mode.value === "ocr") {
    exporting.value?.close();
    emit("searchable");
    return;
  }
  saving.value = true;
  try {
    let list = doc.pages;
    if (mode.value === "range") {
      const ids = new Set<number>();
      for (const part of range.value.split(",")) {
        const match = part.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);
        const start = Number(match?.[1]),
          end = Number(match?.[2] ?? start);
        if (!match || start < 1 || end < start || end > doc.pages.length)
          throw Error("Escribe páginas válidas, por ejemplo 1, 3-5.");
        for (let i = start; i <= end; i++) ids.add(i - 1);
      }
      list = Array.from(ids, (i) => doc.pages[i]);
    }
    const base = doc.title.replace(/\.pdf$/i, "");
    const en = language.value === "en";
    if (mode.value === "word") {
      downloadFile(
        await engine.word(doc.sources, list),
        base + ".docx",
        wordType,
      );
    } else {
      const png = mode.value === "png";
      const opts = png
        ? { ...defaults }
        : { ...settings.value, watermark: settings.value.watermark.trim() };
      encode(opts.watermark);
      const locked = !png && protect.value;
      if (locked && !password.value.trim())
        throw Error("Escribe una contraseña.");
      if (locked && password.value !== confirmation.value)
        throw Error("Las contraseñas no coinciden.");
      const bytes = await engine.export(
        doc.sources,
        png ? [doc.page] : list,
        opts,
        png,
        locked ? password.value : undefined,
      );
      const suffix = png
        ? (en ? "-page-" : "-pagina-") + (doc.index + 1) + ".png"
        : locked
          ? en
            ? "-protected.pdf"
            : "-protegido.pdf"
          : mode.value === "range"
            ? en
              ? "-selection.pdf"
              : "-seleccion.pdf"
            : en
              ? "-edited.pdf"
              : "-editado.pdf";
      downloadFile(bytes, base + suffix, png ? "image/png" : "application/pdf");
    }
    exporting.value?.close();
    emit("downloadStarted");
  } catch (e) {
    rangeError.value = message(e);
  } finally {
    saving.value = false;
  }
}
</script>
<template>
  <dialog
    ref="exporting"
    aria-labelledby="export-title"
    @close="clearSecrets"
    @cancel="saving && $event.preventDefault()"
  >
    <div class="heading">
      <h2 id="export-title">{{ t("Descargar") }}</h2>
      <button
        :title="t('Cerrar')"
        :disabled="saving"
        @click="exporting?.close()"
      >
        <X />
      </button>
    </div>
    <fieldset :disabled="saving">
      <label
        >{{ t("Contenido")
        }}<select v-model="mode">
          <option value="all">{{ t("Todo el PDF") }}</option>
          <option value="range">{{ t("Páginas seleccionadas (PDF)") }}</option>
          <option value="ocr">{{ t("PDF con texto (OCR)") }}</option>
          <option value="word">{{ t("Word editable (.docx)") }}</option>
          <option value="png">{{ t("Página actual (PNG)") }}</option>
        </select></label
      >
      <label v-if="mode === 'range'"
        >{{ t("Páginas") }}<input v-model="range" :placeholder="t('1, 3-5')"
      /></label>
      <p v-if="mode === 'ocr'">
        {{
          t(
            "Reconoce todas las páginas en español y crea una copia con texto que puedes seleccionar y buscar.",
          )
        }}
      </p>
      <p v-if="mode === 'word'">
        {{
          t(
            "El texto y las imágenes pasan a Word. Las tablas y columnas pueden cambiar. Las páginas sin texto se guardan como imágenes. Para editar un escaneo, usa OCR y luego Guardar Word.",
          )
        }}
      </p>
      <template v-if="pdf">
        <label
          >{{ t("Compresión")
          }}<select ref="compressionField" v-model="settings.compression">
            <option value="normal">{{ t("Básica") }}</option>
            <option value="optimized">
              {{ t("Optimizada · sin pérdida") }}
            </option>
            <option value="small">
              {{ t("Alta · recomprimir imágenes") }}
            </option>
          </select></label
        >
        <p v-if="settings.compression === 'small'">
          {{
            t(
              "Puede reducir la calidad de las fotos. El ahorro depende del contenido.",
            )
          }}
        </p>
        <label
          >{{ t("Marca de agua")
          }}<input
            ref="watermarkField"
            v-model="settings.watermark"
            maxlength="70"
            :placeholder="t('Opcional, por ejemplo BORRADOR')"
        /></label>
        <label class="checkbox"
          ><input type="checkbox" v-model="settings.numbering" />{{
            t("Numerar páginas al pie")
          }}</label
        >
        <label class="checkbox"
          ><input type="checkbox" v-model="protect" /><LockKeyhole />{{
            t("Proteger con contraseña")
          }}</label
        >
        <div v-if="protect" class="passwords">
          <label
            >{{ t("Contraseña de apertura")
            }}<input
              type="password"
              v-model="password"
              autocomplete="new-password"
          /></label>
          <label
            >{{ t("Repetir contraseña")
            }}<input
              type="password"
              v-model="confirmation"
              autocomplete="new-password"
          /></label>
          <p>
            {{
              t(
                "Solo la copia PDF se cifra con AES-256. El borrador local queda sin cifrar. Guarda la contraseña para abrir la copia en tu lector de PDF.",
              )
            }}
          </p>
        </div>
      </template>
      <p
        v-if="pdf && doc.pages.some((p) => p.source !== 0 && p.answers?.length)"
      >
        {{
          t(
            "Las respuestas de los PDF añadidos quedan fijas en la copia. Podrás leerlas, pero ya no serán campos editables.",
          )
        }}
      </p>
      <p role="status" class="error" v-if="rangeError">{{ t(rangeError) }}</p>
      <button class="primary" @click="download">
        <Download />{{
          saving
            ? t("Preparando…")
            : mode === "ocr"
              ? t("Continuar con OCR")
              : mode === "word"
                ? t("Guardar Word")
                : t("Guardar copia")
        }}
      </button>
    </fieldset>
  </dialog>
</template>
<style scoped>
fieldset {
  padding: 0;
  border: 0;
  margin: 0;
  min-width: 0;
}
fieldset .checkbox {
  gap: 6px;
}
.passwords p {
  color: var(--muted);
  font-size: 12px;
  margin: 10px 0 0;
}
@media (max-height: 825px) {
  dialog {
    padding: 16px;
  }
  fieldset label,
  fieldset .primary {
    margin-top: 11px;
  }
  fieldset .primary {
    padding: 10px;
  }
}
</style>
