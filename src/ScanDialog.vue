<script setup lang="ts">
import { onUnmounted, ref, shallowRef, computed } from "vue";
import {
  Camera,
  Images,
  X,
  Plus,
  RotateCw,
  Check,
  RefreshCw,
  Contrast,
  Crop,
  Maximize,
  Eye,
  Scan,
} from "@lucide/vue";
import {
  detectPaper,
  fullFrame,
  rectify,
  rotateQuad,
  validQuad,
  type Quad,
} from "./perspective";
import { engine, prepareEngine } from "./engine";
import { transfer } from "comlink";
import { t, language } from "./i18n";

const emit = defineEmits<{ scanned: [files: File[]] }>();
const dialog = ref<HTMLDialogElement>(),
  video = ref<HTMLVideoElement>(),
  photo = ref<HTMLCanvasElement>(),
  picker = ref<HTMLInputElement>();
const review = ref(false),
  mono = ref(false),
  ready = ref(false),
  busy = ref(false),
  error = ref("");
const pages = ref<{ file: File; url: string }[]>([]);
let stream: MediaStream | undefined,
  generation = 0;
const crop = shallowRef<Quad>(fullFrame()),
  detected = shallowRef<Quad | null>(null);
const corrected = ref<HTMLCanvasElement>(),
  showing = ref(false);
const corners = [
  "Esquina superior izquierda",
  "Esquina superior derecha",
  "Esquina inferior derecha",
  "Esquina inferior izquierda",
];
const outline = computed(() =>
  crop.value.map(([x, y]) => x * 100 + "," + y * 100).join(" "),
);
function adjust(index: number, x: number, y: number) {
  if (busy.value) return;
  const next = crop.value.slice() as Quad;
  next[index] = [Math.min(1, Math.max(0, x)), Math.min(1, Math.max(0, y))];
  if (validQuad(next)) crop.value = next;
}
function move(e: PointerEvent, index: number) {
  if (!(e.currentTarget as Element).hasPointerCapture(e.pointerId)) return;
  const r = photo.value!.getBoundingClientRect();
  adjust(index, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
}
function nudge(e: KeyboardEvent, index: number) {
  if (!e.key.startsWith("Arrow")) return;
  e.preventDefault();
  const [x, y] = crop.value[index];
  adjust(
    index,
    x + (e.key === "ArrowLeft" ? -0.01 : e.key === "ArrowRight" ? 0.01 : 0),
    y + (e.key === "ArrowUp" ? -0.01 : e.key === "ArrowDown" ? 0.01 : 0),
  );
}
function sample(limit: number) {
  const src = photo.value!,
    small = document.createElement("canvas");
  const scale = Math.min(1, limit / Math.max(src.width, src.height));
  small.width = Math.max(1, Math.round(src.width * scale));
  small.height = Math.max(1, Math.round(src.height * scale));
  const ctx = small.getContext("2d")!;
  ctx.drawImage(src, 0, 0, small.width, small.height);
  return ctx.getImageData(0, 0, small.width, small.height);
}
function paint(
  canvas: HTMLCanvasElement,
  { width, height, data }: ReturnType<typeof rectify>,
) {
  canvas.width = width;
  canvas.height = height;
  canvas
    .getContext("2d")!
    .putImageData(new ImageData(data, width, height), 0, 0);
}
function togglePreview() {
  if (!showing.value) paint(corrected.value!, rectify(sample(800), crop.value));
  showing.value = !showing.value;
}
function stop() {
  generation++;
  stream?.getTracks().forEach((track) => track.stop());
  stream = undefined;
  ready.value = false;
  if (video.value) video.value.srcObject = null;
}
function clear() {
  stop();
  pages.value.forEach((p) => URL.revokeObjectURL(p.url));
  pages.value = [];
  busy.value = review.value = false;
  if (corrected.value) corrected.value.width = corrected.value.height = 1;
  if (photo.value) photo.value.width = photo.value.height = 1;
  window.removeEventListener("pagehide", stop);
  document.removeEventListener("visibilitychange", pause);
}
function pause() {
  if (document.hidden && !review.value && !busy.value) {
    stop();
    error.value = "La cámara está en pausa.";
  }
}
onUnmounted(clear);
async function start() {
  stop();
  const id = generation;
  error.value = "";
  review.value = false;
  try {
    const media = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: { ideal: "environment" },
        width: { ideal: 2560 },
        height: { ideal: 1920 },
      },
      audio: false,
    });
    if (id !== generation || !dialog.value?.open) {
      media.getTracks().forEach((track) => track.stop());
      return;
    }
    stream = media;
    media.getVideoTracks()[0]?.addEventListener(
      "ended",
      () => {
        if (id === generation) {
          stop();
          error.value = "La cámara está en pausa.";
        }
      },
      { once: true },
    );
    const live = video.value!;
    live.srcObject = media;
    await live.play();
    if (id === generation) ready.value = true;
  } catch {
    if (id !== generation) return;
    stop();
    error.value =
      "No se pudo activar la cámara. Revisa los permisos o elige una foto.";
  }
}
function open() {
  dialog.value?.showModal();
  window.addEventListener("pagehide", stop);
  document.addEventListener("visibilitychange", pause);
  void start();
}
defineExpose({ open });
function preview(input: HTMLVideoElement | ImageBitmap) {
  const w = "videoWidth" in input ? input.videoWidth : input.width;
  const h = "videoHeight" in input ? input.videoHeight : input.height;
  if (!w || !h) return;
  const s = Math.min(1, 2600 / Math.max(w, h));
  const canvas = photo.value!;
  canvas.width = Math.max(1, Math.round(w * s));
  canvas.height = Math.max(1, Math.round(h * s));
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(input, 0, 0, canvas.width, canvas.height);
  stop();
  detected.value = detectPaper(sample(360));
  crop.value = detected.value ?? fullFrame();
  showing.value = false;
  mono.value = false;
  review.value = true;
  error.value = "";
}
async function fromFile() {
  const file = picker.value?.files?.[0];
  if (!file) return;
  picker.value!.value = "";
  stop();
  const id = generation;
  busy.value = true;
  try {
    const bitmap = await createImageBitmap(file);
    try {
      if (id === generation) preview(bitmap);
    } finally {
      bitmap.close();
    }
  } catch {
    if (id === generation)
      error.value = "No se pudo leer la foto. Elige una imagen JPG o PNG.";
  } finally {
    if (dialog.value?.open && (id === generation || review.value))
      busy.value = false;
  }
}
function rotate() {
  const canvas = photo.value!;
  const copy = document.createElement("canvas");
  copy.width = canvas.width;
  copy.height = canvas.height;
  copy.getContext("2d")!.drawImage(canvas, 0, 0);
  canvas.width = copy.height;
  canvas.height = copy.width;
  const context = canvas.getContext("2d")!;
  context.translate(canvas.width, 0);
  context.rotate(Math.PI / 2);
  context.drawImage(copy, 0, 0);
  crop.value = rotateQuad(crop.value);
  if (detected.value) detected.value = rotateQuad(detected.value);
  if (showing.value) paint(corrected.value!, rectify(sample(800), crop.value));
}
function remove(i: number) {
  URL.revokeObjectURL(pages.value[i].url);
  pages.value.splice(i, 1);
}
async function save(finish: boolean) {
  if (busy.value) return;
  const id = generation;
  busy.value = true;
  error.value = "";
  try {
    if (review.value) {
      const src = photo.value!,
        output = document.createElement("canvas");
      await prepareEngine();
      if (id !== generation) return;
      const pixels = src
        .getContext("2d")!
        .getImageData(0, 0, src.width, src.height);
      const result = await engine.straighten(
        transfer(pixels, [pixels.data.buffer]),
        crop.value,
        mono.value,
      );
      if (id !== generation) return;
      paint(output, result);
      const blob = await new Promise<Blob | null>((resolve) =>
        output.toBlob(resolve, "image/jpeg", 0.92),
      );
      if (id !== generation) return;
      if (!blob) throw Error();
      const file = new File(
        [blob],
        language.value === "en" ? "Scan.jpg" : "Escaneo.jpg",
        { type: "image/jpeg" },
      );
      pages.value.push({ file, url: URL.createObjectURL(file) });
    }
    if (finish && pages.value.length) {
      const files = pages.value.map((p) => p.file);
      stop();
      dialog.value?.close();
      emit("scanned", files);
    } else void start();
  } catch {
    error.value = "No se pudo guardar la página. Vuelve a intentarlo.";
  } finally {
    if (dialog.value?.open) busy.value = false;
  }
}
</script>
<template>
  <dialog
    ref="dialog"
    class="scanner"
    aria-labelledby="scan-title"
    @close="clear"
  >
    <div class="heading">
      <h2 id="scan-title">{{ t("Escanear con cámara") }}</h2>
      <button :aria-label="t('Cerrar')" @click="dialog?.close()"><X /></button>
    </div>
    <p>
      {{
        review
          ? showing
            ? t("Así quedará la página al guardarla.")
            : detected && detected === crop
              ? t("Bordes detectados. Ajusta las esquinas si hace falta.")
              : t("Ajusta las cuatro esquinas para corregir la perspectiva.")
          : t(
              "Encuadra el documento con buena luz. Las fotos se procesan en este dispositivo.",
            )
      }}
    </p>
    <div class="viewfinder" v-show="!review">
      <video
        ref="video"
        muted
        playsinline
        autoplay
        :class="{ waiting: !ready }"
      />
      <span v-if="!ready" role="status"
        ><Camera />{{ error ? t(error) : t("Preparando la cámara…") }}</span
      >
    </div>
    <div class="scan-review" v-show="review">
      <canvas ref="corrected" v-show="showing" :class="{ mono }" />
      <div class="scan-frame" v-show="!showing">
        <canvas ref="photo" :class="{ mono }" />
        <svg
          class="scan-mask"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <path
            :d="'M0 0H100V100H0Z M' + outline + 'Z'"
            fill-rule="evenodd"
            fill="#03191099"
          />
          <polygon
            :points="outline"
            vector-effect="non-scaling-stroke"
            fill="none"
            stroke="#ff7859"
            stroke-width="2"
          />
        </svg>
        <button
          v-for="(corner, i) in corners"
          :key="corner"
          class="handle"
          :aria-label="t(corner)"
          :disabled="busy"
          :style="{ left: crop[i][0] * 100 + '%', top: crop[i][1] * 100 + '%' }"
          @pointerdown.prevent="
            ($event.currentTarget as Element).setPointerCapture(
              $event.pointerId,
            )
          "
          @pointermove="move($event, i)"
          @keydown="nudge($event, i)"
        />
      </div>
    </div>
    <p class="error" role="status" v-if="review && error">{{ t(error) }}</p>
    <input
      type="file"
      accept="image/*"
      ref="picker"
      hidden
      @change="fromFile"
    />
    <p v-if="review && busy" role="status">{{ t("Preparando la página…") }}</p>
    <fieldset :disabled="busy">
      <div v-if="review" class="actions">
        <button v-if="!showing && detected" @click="crop = detected">
          <Scan />{{ t("Auto") }}
        </button>
        <button v-if="!showing" @click="crop = fullFrame()">
          <Maximize />{{ t("Foto completa") }}
        </button>
        <button class="border" :aria-pressed="showing" @click="togglePreview">
          <Crop v-if="showing" /><Eye v-else />{{
            showing ? t("Ajustar bordes") : t("Vista previa")
          }}
        </button>
      </div>
      <div class="actions" v-if="review">
        <button @click="start"><RefreshCw />{{ t("Repetir") }}</button>
        <button @click="rotate"><RotateCw />{{ t("Girar") }}</button>
        <button :aria-pressed="mono" @click="mono = !mono">
          <Contrast />{{ t("Grises") }}
        </button>
      </div>
      <div class="actions" v-else>
        <button class="border" @click="picker?.click()">
          <Images />{{ t("Elegir foto") }}
        </button>
        <button v-if="error" class="border" @click="start">
          <RefreshCw />{{ t("Reintentar") }}
        </button>
        <button
          v-else
          class="primary"
          :disabled="!ready"
          @click="preview(video!)"
        >
          <Camera />{{ t("Capturar") }}
        </button>
      </div>
      <div class="scan-pages" v-if="pages.length">
        <button
          v-for="(item, i) in pages"
          :key="item.url"
          :aria-label="t('Quitar página') + ' ' + (i + 1)"
          @click="remove(i)"
        >
          <img :src="item.url" alt="" />{{ i + 1 }}<X />
        </button>
      </div>
      <div class="actions" v-if="review || pages.length">
        <button class="border" v-if="review" @click="save(false)">
          <Plus />{{ t("Otra página") }}
        </button>
        <button class="primary" @click="save(true)">
          <Check />{{ t("Usar páginas") }} ({{ pages.length + Number(review) }})
        </button>
      </div>
    </fieldset>
  </dialog>
</template>
<style>
.scanner {
  width: min(540px, 95vw);
  padding: 20px;
}
.scanner fieldset {
  padding: 0;
  border: 0;
  min-width: 0;
  margin: 0;
}
.scanner .actions {
  margin-top: 12px;
  gap: 6px;
  flex-wrap: wrap;
}
.scanner .actions button {
  margin: 0;
  flex: 1 0 auto;
  width: auto;
  min-height: 42px;
  padding: 9px;
}
.viewfinder,
.scan-review {
  display: flex;
  align-items: center;
  justify-content: center;
  background: #132621;
  color: white;
  border-radius: 14px;
  min-height: 140px;
  overflow: hidden;
}
.viewfinder {
  position: relative;
}
.viewfinder video.waiting {
  position: absolute;
  inset: 0;
  opacity: 0;
}
.viewfinder span {
  display: grid;
  gap: 10px;
  justify-items: center;
  text-align: center;
  padding: 20px;
}
.viewfinder video {
  max-height: 44dvh;
  width: 100%;
  object-fit: contain;
}
.scan-review {
  padding: 18px;
}
.scan-frame {
  position: relative;
  max-width: 100%;
}
.scan-review canvas {
  display: block;
  max-width: 100%;
  max-height: 42dvh;
  width: auto;
  height: auto;
}
.scan-review .mono {
  filter: grayscale(1) contrast(1.5);
}
.scanner .scan-mask {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}
.scan-frame .handle {
  position: absolute;
  width: 36px;
  height: 36px;
  padding: 0;
  transform: translate(-50%, -50%);
  touch-action: none;
}
.scan-frame .handle:after {
  content: "";
  width: 14px;
  height: 14px;
  background: #e44828;
  border: 2px solid white;
  box-shadow: 0 1px 6px #0006;
  border-radius: 50%;
}
.scan-frame .handle:hover {
  background: transparent;
}
.scan-pages {
  display: flex;
  gap: 6px;
  overflow: auto;
  margin-top: 12px;
}
.scan-pages button {
  padding: 4px 7px;
  background: var(--base);
  border: 1px solid var(--line);
}
.scan-pages img {
  width: 34px;
  height: 42px;
  object-fit: contain;
}
@media (max-width: 450px) {
  .scanner {
    padding: 14px;
  }
  .scanner .actions button {
    font-size: 12px;
    padding: 6px;
    gap: 4px;
  }
}
</style>
