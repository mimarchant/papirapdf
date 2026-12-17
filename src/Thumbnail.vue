<script setup lang="ts">
import { ref, watch, onMounted, onUnmounted } from "vue";
import { engine } from "./engine";
import type { Page, Source } from "./model";
const props = defineProps<{ item: Page; source: Source }>();
const img = ref<HTMLElement>(),
  src = ref(""),
  visible = ref(false);
let observer: IntersectionObserver;
onMounted(() => {
  observer = new IntersectionObserver(
    ([entry]) => (visible.value = entry.isIntersecting),
    { rootMargin: "100px" },
  );
  observer.observe(img.value!);
});
function clear() {
  if (src.value) URL.revokeObjectURL(src.value);
  src.value = "";
}
watch(
  [visible, () => props.item],
  ([isVisible, item], _, cleanup) => {
    clear();
    if (!isVisible) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const { png } = await engine.render(props.source, item, 205, false);
        if (cancelled) return;
        src.value = URL.createObjectURL(new Blob([png], { type: "image/png" }));
      } catch {
        if (!cancelled) clear();
      }
    }, 25);
    cleanup(() => {
      cancelled = true;
      clearTimeout(timer);
    });
  },
  { flush: "post" },
);
onUnmounted(() => {
  observer?.disconnect();
  clear();
});
</script>
<template>
  <span ref="img" class="mini"
    ><img
      v-if="src"
      alt=""
      :src="src"
      :style="{ transform: 'rotate(' + item.rotation + 'deg)' }"
  /></span>
</template>
