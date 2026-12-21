<script setup lang="ts">
import { ref, computed, shallowRef, onUnmounted } from "vue";
import {
  X,
  FilePlus2,
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  LockKeyhole,
  Scan,
  Minus,
  Plus,
} from "@lucide/vue";
import { engine, prepareEngine } from "./engine";
import { useDocument } from "./document";
import { t } from "./i18n";
import { message } from "./model";
import type { Change, Diff, VisualPage } from "./compare";

const doc = useDocument();
const dialog = ref<HTMLDialogElement>();
const files = shallowRef<(File | null)[]>([null, null]);
const current = ref(false),
  loading = ref(false),
  error = ref(""),
  count = ref(0),
  position = ref(0),
  checked = ref(0),
  show = ref(true),
  zoom = ref(1);
const states = ref<Change[]>([]);
const view = shallowRef<{ images: (string | undefined)[]; diff: Diff }>();
const titles = {
  same: "Sin cambios visibles",
  changed: "Con cambios",
  added: "Página añadida",
  removed: "Página eliminada",
};
const names = computed(() => [
  current.value ? doc.title : files.value[0]?.name,
  files.value[1]?.name,
]);
const changes = computed(() =>
  states.value.flatMap((s, i) => (s && s !== "same" ? [i] : [])),
);
let run = 0,
  request = 0;
function clearPage() {
  for (const url of view.value?.images ?? []) if (url) URL.revokeObjectURL(url);
  view.value = undefined;
}
function reset() {
  run++;
  request++;
  clearPage();
  if (engine) void engine.closeComparison();
  loading.value = false;
  count.value = 0;
  states.value = [];
  checked.value = 0;
  error.value = "";
  position.value = 0;
  zoom.value = 1;
  show.value = true;
}
function close() {
  reset();
  files.value = [null, null];
}
function open(active = false) {
  current.value = active;
  dialog.value?.showModal();
}
defineExpose({ open });
onUnmounted(close);
function select(index: number, e: Event) {
  const input = e.target as HTMLInputElement,
    file = input.files?.[0];
  if (!file) return;
  const list = files.value.slice();
  list[index] = file;
  files.value = list;
  input.value = "";
  error.value = "";
}
function image(page?: VisualPage) {
  if (page)
    return URL.createObjectURL(new Blob([page.png], { type: "image/png" }));
}
async function display(i: number) {
  if (i < 0 || i >= count.value) return;
  const ticket = ++request;
  position.value = i;
  clearPage();
  try {
    const diff = await engine.inspectComparison(i, true);
    if (ticket !== request) return;
    states.value[i] = diff.status;
    view.value = { diff, images: [image(diff.left), image(diff.right)] };
  } catch (e) {
    if (ticket === request) {
      reset();
      error.value = message(e);
    }
  }
}
async function start() {
  if (!files.value[1] || (!current.value && !files.value[0]) || loading.value)
    return;
  reset();
  const id = run;
  loading.value = true;
  try {
    await prepareEngine();
    if (id !== run) return;
    const bytes = async (file: File) =>
      new Uint8Array(await file.arrayBuffer());
    const a = current.value
      ? { sources: doc.sources, pages: doc.pages }
      : await bytes(files.value[0]!);
    const b = await bytes(files.value[1]!);
    if (id !== run) return;
    const sizes = await engine.beginComparison(a, b);
    if (id !== run) return;
    count.value = Math.max(...sizes);
    loading.value = false;
    await display(0);
    // Keep the worker responsive to page jumps and closing the dialog.
    for (let i = 0; i < count.value && id === run; i++) {
      if (!states.value[i]) {
        const result = await engine.inspectComparison(i, false);
        if (id !== run) return;
        states.value[i] = result.status;
      }
      checked.value = i + 1;
    }
  } catch (e) {
    if (id === run) {
      reset();
      error.value = message(e);
    }
  }
}
function jump() {
  const i = changes.value.find((i) => i > position.value) ?? changes.value[0];
  if (i !== undefined) void display(i);
}
</script>
<template>
  <dialog
    ref="dialog"
    class="compare-dialog"
    :class="{ wide: count }"
    aria-labelledby="compare-title"
    @close="close"
  >
    <div class="heading">
      <h2 id="compare-title">{{ t("Comparar PDF") }}</h2>
      <button :aria-label="t('Cerrar')" @click="dialog?.close()"><X /></button>
    </div>
    <template v-if="!count">
      <p>
        {{
          t(
            "Compara dos versiones por número de página. Se resaltan diferencias visuales, incluso en escaneos. Los cambios muy pequeños pueden pasar inadvertidos.",
          )
        }}
      </p>
      <div class="file-pair">
        <label
          v-for="(title, i) in ['Original', 'Nueva versión']"
          :key="title"
          :class="{ locked: current && !i }"
        >
          <FilePlus2 /><strong>{{ t(title) }}</strong>
          <span>{{ names[i] || t("Elegir PDF") }}</span>
          <small v-if="current && !i">{{
            t("Incluye tus ediciones actuales")
          }}</small>
          <input
            v-else
            type="file"
            :aria-label="t(title)"
            :disabled="loading"
            accept=".pdf,application/pdf"
            @change="select(i, $event)"
          />
        </label>
      </div>
      <p class="compare-local">
        <LockKeyhole />{{ t("Tus archivos se quedan en este dispositivo.") }}
      </p>
      <button
        class="primary"
        :disabled="!names[0] || !names[1] || loading"
        @click="start"
      >
        {{ t(loading ? "Preparando…" : "Comparar") }}<ArrowRight />
      </button>
    </template>
    <template v-else>
      <div class="compare-summary">
        <strong aria-live="polite"
          >{{ t("Páginas con cambios") }} · {{ changes.length }} /
          {{ count }}</strong
        >
        <span v-if="checked < count"
          >{{ t("Revisando") }} {{ checked }} / {{ count }}</span
        >
        <button class="border" @click="jump" :disabled="!changes.length">
          {{ t("Siguiente cambio") }}<ArrowRight />
        </button>
        <button @click="reset">{{ t("Cambiar archivos") }}</button>
      </div>
      <div class="compare-controls">
        <button
          :title="t('Página anterior')"
          :disabled="!position"
          @click="display(position - 1)"
        >
          <ChevronLeft />
        </button>
        <select
          :aria-label="t('Página')"
          :value="position"
          @change="display(Number(($event.target as HTMLSelectElement).value))"
        >
          <option v-for="n in count" :key="n" :value="n - 1">
            {{ n }} · {{ t(titles[states[n - 1]] || "Revisando") }}
          </option>
        </select>
        <button
          :title="t('Página siguiente')"
          :disabled="position === count - 1"
          @click="display(position + 1)"
        >
          <ChevronRight />
        </button>
        <button :title="t('Alejar')" :disabled="zoom <= 1" @click="zoom -= 0.5">
          <Minus />
        </button>
        <button
          :title="t('Acercar')"
          :disabled="zoom >= 3"
          @click="zoom += 0.5"
        >
          <Plus />
        </button>
        <button :aria-pressed="show" @click="show = !show">
          <Scan />{{ t("Resaltar") }}
        </button>
      </div>
      <div class="diff-scroll" :key="position">
        <div v-if="view" class="diff-pair" :style="{ width: zoom * 100 + '%' }">
          <figure v-for="(p, i) in [view.diff.left, view.diff.right]" :key="i">
            <figcaption :title="names[i]">
              <i :class="{ newer: i === 1 }" />{{
                t(i ? "Nueva versión" : "Original")
              }}
              · {{ names[i] }}
            </figcaption>
            <div v-if="p" class="diff-page">
              <img
                :src="view.images[i]"
                :alt="t(i ? 'Nueva versión' : 'Original')"
              />
              <svg
                v-if="show && view.diff.path"
                :viewBox="'0 0 ' + p.width + ' ' + p.height"
                aria-hidden="true"
              >
                <path
                  :d="view.diff.path"
                  :fill="i ? '#00a77b' : '#ff522b'"
                  fill-opacity=".32"
                />
              </svg>
            </div>
            <p v-else class="diff-empty">{{ t(titles[view.diff.status]) }}</p>
          </figure>
        </div>
        <p v-else>{{ t("Preparando…") }}</p>
      </div>
    </template>
    <p v-if="error" class="error" aria-live="polite">{{ t(error) }}</p>
  </dialog>
</template>
<style>
.compare-dialog {
  width: min(540px, 95vw);
}
.compare-dialog.wide {
  width: min(1350px, 97vw);
  height: 94dvh;
  max-height: 96dvh;
}
.compare-dialog.wide[open] {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.file-pair,
.diff-pair {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}
.file-pair label {
  cursor: pointer;
  position: relative;
  padding: 22px 8px;
  border: 1.5px dashed var(--muted);
  border-radius: 14px;
  display: flex;
  text-align: center;
  align-items: center;
  gap: 9px;
  flex-direction: column;
  overflow-wrap: anywhere;
  background: var(--base);
  margin: 0;
}
.file-pair label:hover,
.file-pair label:focus-within {
  border-color: var(--accent);
  background: var(--soft);
}
.file-pair label.locked {
  cursor: default;
  border-style: solid;
}
.file-pair input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  cursor: pointer;
  opacity: 0;
}
.file-pair span,
.file-pair svg {
  color: var(--accent);
}
.compare-local,
.compare-summary,
.compare-controls,
.diff-pair figcaption {
  display: flex;
  gap: 7px;
  align-items: center;
}
.compare-local {
  font-size: 13px;
  margin: 18px 0 0;
}
.compare-summary,
.compare-controls {
  font-size: 13px;
  flex-wrap: wrap;
}
.compare-summary strong {
  margin-right: auto;
}
.compare-controls select {
  width: auto;
  max-width: 62%;
  margin: 0;
  font-size: 13px;
}
.compare-controls button,
.compare-summary button {
  padding: 8px;
}
.diff-scroll {
  overflow: auto;
  flex: 1;
  background: var(--desk);
  border-radius: 12px;
  padding: 14px;
  min-height: 160px;
}
.diff-pair figure {
  margin: 0;
  min-width: 0;
}
.diff-pair figcaption {
  font-weight: 650;
  margin-bottom: 10px;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-size: 13px;
}
.diff-pair i {
  background: #ed5933;
  width: 10px;
  height: 10px;
  border-radius: 50%;
  flex: none;
}
.diff-pair i.newer {
  background: #0a956c;
}
.diff-page {
  position: relative;
  box-shadow: 0 2px 6px #0002;
}
.diff-page img,
.diff-page svg {
  display: block;
  width: 100%;
  height: auto;
}
.diff-page svg {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.diff-empty {
  padding-block: 50px;
  text-align: center;
}
@media (max-width: 650px) {
  .compare-dialog {
    padding: 15px;
  }
  .diff-pair {
    grid-template-columns: 1fr;
  }
  .compare-dialog.wide[open] {
    gap: 6px;
  }
  .compare-summary {
    gap: 3px;
    font-size: 12px;
  }
  .compare-summary strong {
    flex-basis: 100%;
  }
  .compare-summary button {
    font-size: 12px;
    padding: 6px 7px;
  }
  .compare-controls {
    display: grid;
    grid-template-columns: 36px 1fr 36px;
    gap: 3px;
  }
  .compare-controls select {
    max-width: 100%;
    width: 100%;
    min-width: 0;
  }
  .compare-controls button:last-child {
    grid-area: 2/2;
  }
  .compare-controls button:nth-child(5) {
    grid-area: 2/3;
  }
  .diff-scroll {
    padding: 10px;
  }
}
</style>
