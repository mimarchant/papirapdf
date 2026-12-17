<script setup>
import { ref, watch, onMounted, onUnmounted } from "vue";
import { preview } from "./pdf";
const props = defineProps(["item", "source"]);
const img = ref(null),
  src = ref(""),
  visible = ref(false);
let observer;
onMounted(() => {
  observer = new IntersectionObserver(
    ([entry]) => (visible.value = entry.isIntersecting),
    { rootMargin: "100px" },
  );
  observer.observe(img.value);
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
    const timer = setTimeout(() => {
      try {
        const { png } = preview(props.source, item, 205, false);
        src.value = URL.createObjectURL(new Blob([png], { type: "image/png" }));
      } catch {
        clear();
      }
    }, 25);
    cleanup(() => clearTimeout(timer));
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
