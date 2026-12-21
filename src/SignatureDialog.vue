<script setup lang="ts">
import { t } from "./i18n";
import { nextTick, ref, shallowRef } from "vue";
import { X, Trash2, Undo2, PenTool, Check } from "@lucide/vue";
import {
  signatures,
  saveSignature,
  deleteSignature,
  type SavedSignature,
} from "./draft";
import { message } from "./model";

const emit = defineEmits<{ insert: [file: Blob] }>();
const dialog = ref<HTMLDialogElement>(),
  pad = ref<HTMLCanvasElement>();
const list = shallowRef<(SavedSignature & { url: string })[]>([]);
const name = ref(""),
  remember = ref(false),
  color = ref("#153567"),
  error = ref(""),
  busy = ref(false);
const removeId = ref(""),
  hasInk = ref(false),
  storage = ref(true);
let pointer = -1;
function reset() {
  pointer = -1;
  const c = pad.value!;
  c.getContext("2d")!.clearRect(0, 0, c.width, c.height);
  hasInk.value = false;
}
function clear() {
  for (const item of list.value) URL.revokeObjectURL(item.url);
  list.value = [];
  remember.value = false;
  name.value = "";
  removeId.value = "";
  error.value = "";
  reset();
}
async function open() {
  await nextTick();
  dialog.value?.showModal();
  storage.value = true;
  try {
    const items = await signatures();
    if (dialog.value?.open)
      list.value = items.map((item) => ({
        ...item,
        url: URL.createObjectURL(item.png),
      }));
  } catch {
    storage.value = false;
  }
}
defineExpose({ open });
function endDraw(e: PointerEvent) {
  if (pointer === e.pointerId) pointer = -1;
}
function draw(e: PointerEvent, start = false) {
  const canvas = pad.value!;
  if (start) {
    if (!e.isPrimary || e.button !== 0 || busy.value) return;
    pointer = e.pointerId;
    canvas.setPointerCapture(pointer);
  }
  if (e.pointerId !== pointer) return;
  const ctx = canvas.getContext("2d")!,
    rect = canvas.getBoundingClientRect();
  const x = ((e.clientX - rect.left) * canvas.width) / rect.width,
    y = ((e.clientY - rect.top) * canvas.height) / rect.height;
  if (start) {
    ctx.beginPath();
    ctx.moveTo(x, y);
  } else {
    ctx.strokeStyle = color.value;
    ctx.lineCap = ctx.lineJoin = "round";
    ctx.lineWidth = 6;
    ctx.lineTo(x, y);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x, y);
    hasInk.value = true;
  }
}
async function remove(item: SavedSignature & { url: string }) {
  if (removeId.value !== item.id) {
    removeId.value = item.id;
    return;
  }
  try {
    await deleteSignature(item.id);
    URL.revokeObjectURL(item.url);
    list.value = list.value.filter((s) => s.id !== item.id);
    removeId.value = "";
  } catch {
    error.value = "No se pudo eliminar la firma.";
  }
}
// Trim transparent space so dragging and resizing use the actual signature bounds.
function crop() {
  const c = pad.value!,
    ctx = c.getContext("2d")!,
    { width: w, height: h } = c;
  const data = ctx.getImageData(0, 0, w, h).data;
  let left = w,
    top = h,
    right = 0,
    bottom = 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (data[(y * w + x) * 4 + 3]) {
        left = Math.min(x, left);
        top = Math.min(y, top);
        right = Math.max(x, right);
        bottom = Math.max(y, bottom);
      }
  if (right - left < 5 || bottom - top < 2)
    throw Error("Dibuja una firma antes de insertarla.");
  const copy = document.createElement("canvas");
  copy.width = right - left + 16;
  copy.height = bottom - top + 16;
  copy.getContext("2d")!.drawImage(c, 8 - left, 8 - top);
  return new Promise<Blob>((resolve, reject) =>
    copy.toBlob((blob) =>
      blob ? resolve(blob) : reject(Error("No se pudo crear la firma.")),
    ),
  );
}
function insert(png: Blob) {
  emit("insert", png);
  dialog.value?.close();
}
async function create() {
  if (busy.value) return;
  busy.value = true;
  error.value = "";
  try {
    const png = await crop();
    if (remember.value) {
      try {
        await saveSignature({
          id: crypto.randomUUID(),
          name: name.value.trim() || t("Firma") + " " + (list.value.length + 1),
          png,
        });
      } catch {
        remember.value = false;
        throw Error("No se pudo guardar. Puedes insertarla una sola vez.");
      }
    }
    insert(png);
  } catch (e) {
    error.value = message(e);
  } finally {
    busy.value = false;
  }
}
</script>
<template>
  <dialog
    class="signatures"
    ref="dialog"
    aria-labelledby="sign-title"
    @close="clear"
    @cancel="busy && $event.preventDefault()"
  >
    <div class="heading">
      <h2 id="sign-title">{{ t("Mis firmas") }}</h2>
      <button
        :aria-label="t('Cerrar')"
        :disabled="busy"
        @click="dialog?.close()"
      >
        <X />
      </button>
    </div>
    <p v-if="list.length">{{ t("Elige una firma para insertarla.") }}</p>
    <div v-for="s in list" :key="s.id" class="saved-sign">
      <button
        :disabled="busy"
        :aria-label="t('Insertar') + ' ' + s.name"
        @click="insert(s.png)"
      >
        <img :src="s.url" alt="" />{{ s.name }}
      </button>
      <button
        class="delete"
        :disabled="busy"
        :aria-label="
          (removeId === s.id
            ? t('Confirmar eliminación de') + ' '
            : t('Eliminar') + ' ') + s.name
        "
        @click="remove(s)"
      >
        <Trash2 /><span v-if="removeId === s.id">{{ t("Eliminar") }}</span>
      </button>
    </div>
    <div class="heading draw-title">
      <h3>{{ t("Nueva firma") }}</h3>
      <button @click="reset" :disabled="!hasInk || busy">
        <Undo2 />{{ t("Limpiar") }}
      </button>
    </div>
    <div class="signature-pad">
      <canvas
        ref="pad"
        width="1200"
        height="450"
        :aria-label="t('Dibuja tu firma')"
        @pointerdown="draw($event, true)"
        @pointermove="draw($event)"
        @pointerup="endDraw"
        @pointercancel="endDraw"
        @lostpointercapture="endDraw"
      />
      <span v-if="!hasInk"><PenTool />{{ t("Firma aquí") }}</span>
    </div>
    <div class="inks">
      <button
        v-for="(label, hex) in {
          '#153567': 'Azul',
          '#151515': 'Negro',
          '#195747': 'Verde',
        }"
        :key="hex"
        :aria-label="t(label)"
        :style="{ '--ink': hex }"
        :aria-pressed="color === hex"
        @click="color = hex"
      />
    </div>
    <label v-if="storage" class="checkbox"
      ><input type="checkbox" v-model="remember" />{{
        t("Guardar en este navegador")
      }}</label
    >
    <label v-if="remember"
      >{{ t("Nombre de la firma")
      }}<input v-model="name" maxlength="40" :placeholder="t('Personal')"
    /></label>
    <p v-if="remember">
      {{
        t(
          "Quien use este perfil podrá reutilizarla. Evita guardarla en equipos compartidos.",
        )
      }}
    </p>
    <p v-else-if="!storage">
      {{ t("El almacenamiento está bloqueado. Puedes firmar sin guardar.") }}
    </p>
    <p v-else>
      {{
        t(
          "La firma se inserta como imagen. Puedes moverla y cambiar su tamaño.",
        )
      }}
    </p>
    <p v-if="error" class="error" aria-live="polite">{{ t(error) }}</p>
    <button class="primary" @click="create" :disabled="!hasInk || busy">
      <Check />{{ remember ? t("Guardar e insertar") : t("Insertar firma") }}
    </button>
  </dialog>
</template>
<style>
.signatures {
  width: min(94vw, 500px);
}
.saved-sign,
.inks {
  display: flex;
  align-items: center;
}
.saved-sign {
  border: 1px solid var(--line);
  border-radius: 12px;
  margin: 6px 0;
}
.saved-sign button:first-child {
  flex: 1;
  justify-content: start;
  overflow-wrap: anywhere;
  font-size: 13px;
  min-width: 0;
}
.saved-sign img {
  width: 40%;
  height: 50px;
  object-fit: contain;
  background: white;
  border-radius: 6px;
  padding: 4px;
}
.draw-title {
  margin: 20px 0 8px;
}
.signature-pad {
  background: #fff;
  position: relative;
  outline: 1px solid var(--line);
  border-radius: 12px;
  overflow: hidden;
}
.signature-pad canvas {
  display: block;
  width: 100%;
  touch-action: none;
  cursor: crosshair;
}
.signature-pad span {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  color: #64706d;
  pointer-events: none;
}
.inks {
  gap: 7px;
  margin-top: 8px;
}
.inks button {
  padding: 7px;
}
.inks button:before {
  content: "";
  background: var(--ink);
  width: 22px;
  height: 22px;
  border-radius: 100%;
}
.signatures .checkbox {
  margin-top: 8px;
  gap: 7px;
}
.signatures input[type="checkbox"] {
  width: 18px;
  height: 18px;
  accent-color: var(--accent);
}
</style>
