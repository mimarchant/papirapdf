import { watch, shallowRef, onUnmounted, type Ref } from "vue";
import { engine } from "./engine";
import type { Source, Page, Preview } from "./model";
export function usePreview(
  page: Readonly<Ref<Page>>,
  sources: Ref<Source[]>,
  fail: (e: unknown) => void,
) {
  const render = shallowRef<(Preview & { src: string }) | null>(null);
  function clear() {
    if (render.value) URL.revokeObjectURL(render.value.src);
    render.value = null;
  }
  watch(page, async (p, previous, onCleanup) => {
    let cancelled = false;
    onCleanup(() => {
      cancelled = true;
    });
    if (p?.key !== previous?.key || !p) clear();
    if (!p) return;
    try {
      const info = await engine.render(sources.value[p.source], p, 1750, true);
      if (cancelled) return;
      clear();
      render.value = {
        ...info,
        src: URL.createObjectURL(new Blob([info.png], { type: "image/png" })),
      };
    } catch (e) {
      if (!cancelled) {
        clear();
        fail(e);
      }
    }
  });
  onUnmounted(clear);
  return render;
}
