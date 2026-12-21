<script setup lang="ts">
import { nextTick, onUnmounted, ref, watch } from "vue";
import { GripVertical } from "@lucide/vue";
import { useDocument } from "./document";
import Thumbnail from "./Thumbnail.vue";
import { t } from "./i18n";
const doc = useDocument();
const props = defineProps<{ disabled: boolean }>();
const emit = defineEmits<{
  navigate: [index: number];
  move: [from: number, to: number];
}>();
const list = ref<HTMLElement>();
const from = ref(-1),
  to = ref(-1),
  message = ref("");
let pointer = -1,
  origin = 0,
  x = 0,
  y = 0,
  frame = 0,
  source = -1;
let suppress = false;
function start(event: PointerEvent, i: number) {
  if (
    props.disabled ||
    !event.isPrimary ||
    event.button !== 0 ||
    doc.pages.length < 2
  )
    return;
  if (
    event.pointerType === "touch" &&
    !(event.target as Element).closest(".grip")
  )
    return;
  const row = event.currentTarget as HTMLElement;
  suppress = false;
  pointer = event.pointerId;
  row.setPointerCapture(pointer);
  origin = event.clientY;
  source = i;
}
function update() {
  const el = list.value!;
  const box = el.getBoundingClientRect();
  if (
    x < box.left - 25 ||
    x > box.right + 25 ||
    y < box.top - 36 ||
    y > box.bottom + 36
  ) {
    to.value = -1;
    return;
  }
  if (y < box.top + 32) el.scrollTop -= 7;
  else if (y > box.bottom - 32) el.scrollTop += 7;
  // All rows have equal height. Use the nearest row as the destination even during auto-scroll.
  const first = el.children[0].getBoundingClientRect();
  const pitch = el.children[1].getBoundingClientRect().top - first.top;
  to.value = Math.max(
    0,
    Math.min(doc.pages.length - 1, Math.floor((y - first.top) / pitch)),
  );
}
function tick() {
  if (from.value < 0) return;
  update();
  frame = requestAnimationFrame(tick);
}
function move(event: PointerEvent) {
  if (event.pointerId !== pointer) return;
  x = event.clientX;
  y = event.clientY;
  if (from.value === -1 && Math.abs(y - origin) > 5) {
    suppress = true;
    from.value = source;
    tick();
  }
}
function cancel() {
  cancelAnimationFrame(frame);
  pointer = from.value = to.value = -1;
}
function finish(event: PointerEvent) {
  if (event.pointerId !== pointer) return;
  if (from.value >= 0) {
    x = event.clientX;
    y = event.clientY;
    update();
    reorder(from.value, to.value);
  }
  cancel();
}
function reorder(a: number, b: number) {
  if (props.disabled || b === a || b < 0 || b >= doc.pages.length) return;
  emit("move", a, b);
  message.value = t("Página") + " " + (a + 1) + " → " + (b + 1);
  nextTick(() => {
    const row = list.value?.children[b] as HTMLElement | undefined;
    row?.focus({ preventScroll: true });
    row?.scrollIntoView({ block: "nearest" });
  });
}
watch(() => doc.pages, cancel);
onUnmounted(cancel);
</script>
<template>
  <div
    class="list reorder-list"
    ref="list"
    :class="{ sorting: from >= 0 }"
    @dragstart.prevent
    @keydown.esc="cancel"
  >
    <button
      v-for="(p, i) in doc.pages"
      class="row"
      :key="p.key"
      :aria-label="t('Página') + ' ' + (i + 1)"
      :aria-pressed="doc.index === i"
      :class="{
        dragging: i === from,
        before: to === i && from > i,
        after: to === i && from < i,
      }"
      :title="t('Arrastra para reordenar o usa Alt + ↑/↓')"
      @pointerdown="start($event, i)"
      @pointermove="move"
      @pointerup="finish"
      @pointercancel="cancel"
      @lostpointercapture="cancel"
      @click="
        if (!$event.detail || !suppress) emit('navigate', i);
        suppress = false;
      "
      @keydown.alt.up.prevent="reorder(i, i - 1)"
      @keydown.alt.down.prevent="reorder(i, i + 1)"
    >
      <Thumbnail :item="p" :source="doc.sources[p.source]" /><span class="grip"
        ><GripVertical v-if="doc.pages.length > 1" />{{ i + 1 }}</span
      >
    </button>
  </div>
  <span class="sr-only" aria-live="polite">{{ message }}</span>
</template>
<style>
.reorder-list {
  user-select: none;
  overscroll-behavior: contain;
  padding: 4px;
}
.reorder-list .row {
  position: relative;
  cursor: grab;
  padding: 8px 6px 0;
  gap: 0;
}
.reorder-list img {
  pointer-events: none;
}
.reorder-list .grip {
  touch-action: none;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  width: 100%;
  height: 33px;
}
.reorder-list .grip svg {
  width: 15px;
  color: var(--muted);
}
.sorting .row {
  cursor: grabbing;
}
.reorder-list .dragging {
  opacity: 0.45;
}
.reorder-list .before:before,
.reorder-list .after:after {
  content: "";
  position: absolute;
  left: 0;
  right: 0;
  height: 4px;
  border-radius: 5px;
  background: var(--accent);
}
.reorder-list .before:before {
  top: -4px;
}
.reorder-list .after:after {
  bottom: -4px;
}
.sr-only {
  position: absolute;
  clip-path: inset(50%);
  width: 1px;
  height: 1px;
  overflow: hidden;
}
@media (pointer: coarse) {
  .reorder-list .grip {
    height: 44px;
  }
}
</style>
