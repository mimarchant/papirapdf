<script setup lang="ts">
import { t, language } from "./i18n";
import { ref } from "vue";
import { X, Download } from "@lucide/vue";
import { defaults, encode, message } from "./model";
import { useDocument } from "./document";
import { engine } from "./engine";
const emit = defineEmits<{ downloadStarted: [] }>();
const doc = useDocument();
const exporting = ref<HTMLDialogElement>();
const range = ref(""),
  mode = ref("all"),
  rangeError = ref(""),
  saving = ref(false);
const watermarkField = ref<HTMLInputElement>(),
  compressionField = ref<HTMLSelectElement>();
const settings = ref({ ...defaults });
function open(value = "all") {
  mode.value = value === "range" || value === "png" ? value : "all";
  range.value = String(doc.index + 1);
  rangeError.value = "";
  settings.value = { ...defaults, numbering: value === "number" };
  exporting.value?.showModal();
  if (value === "watermark") watermarkField.value?.focus();
  if (value === "compress") compressionField.value?.focus();
}
defineExpose({ open });
async function download() {
  if (saving.value) return;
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
    const png = mode.value === "png";
    const opts = png
      ? { ...defaults }
      : { ...settings.value, watermark: settings.value.watermark.trim() };
    encode(opts.watermark);
    const bytes = await engine.export(
      doc.sources,
      png ? [doc.page] : list,
      opts,
      png,
    );
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([bytes], { type: png ? "image/png" : "application/pdf" }),
    );
    a.download =
      doc.title.replace(/\.pdf$/i, "") +
      (png
        ? (language.value === "en" ? "-page-" : "-pagina-") +
          (doc.index + 1) +
          ".png"
        : mode.value === "range"
          ? language.value === "en"
            ? "-selection.pdf"
            : "-seleccion.pdf"
          : language.value === "en"
            ? "-edited.pdf"
            : "-editado.pdf");
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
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
  <dialog ref="exporting" @cancel="saving && $event.preventDefault()">
    <div class="heading">
      <h2>{{ t("Descargar") }}</h2>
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
          <option value="png">{{ t("Página actual (PNG)") }}</option>
        </select></label
      >
      <label v-if="mode === 'range'"
        >{{ t("Páginas") }}<input v-model="range" :placeholder="t('1, 3-5')"
      /></label>
      <template v-if="mode !== 'png'">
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
      </template>
      <p
        v-if="
          mode !== 'png' &&
          doc.pages.some((p) => p.source !== 0 && p.answers?.length)
        "
      >
        {{
          t(
            "Las respuestas de los PDF añadidos quedan fijas en la copia. Podrás leerlas, pero ya no serán campos editables.",
          )
        }}
      </p>
      <p class="error" v-if="rangeError">{{ t(rangeError) }}</p>
      <button class="primary" @click="download">
        <Download />{{ saving ? t("Preparando…") : t("Guardar copia") }}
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
</style>
