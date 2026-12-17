import { defineStore } from "pinia";
import { ref, shallowRef, computed } from "vue";
import type { Page, Source } from "./model";
type Snapshot = [Page[], number, string];
export const useDocument = defineStore("document", () => {
  const sources = shallowRef<Source[]>([]);
  const title = ref(""),
    pages = shallowRef<Page[]>([]),
    index = ref(0);
  const page = computed(() => pages.value[index.value]);
  const history = shallowRef<Snapshot[]>([]),
    future = shallowRef<Snapshot[]>([]);
  function commit(list: Page[], i = index.value, label = "Editar página") {
    const before: Snapshot = [pages.value, index.value, label];
    history.value = [...history.value.slice(-59), before];
    future.value = [];
    pages.value = list;
    index.value = i;
  }
  function restore(redo = false) {
    const from = redo ? future : history,
      to = redo ? history : future;
    if (!from.value.length) return;
    const [list, i, label] = from.value.at(-1)!;
    to.value = [...to.value, [pages.value, index.value, label]];
    from.value = from.value.slice(0, -1);
    pages.value = list;
    index.value = i;
  }
  function clear() {
    sources.value = [];
    title.value = "";
    pages.value = [];
    index.value = 0;
    history.value = [];
    future.value = [];
  }
  return {
    sources,
    title,
    pages,
    index,
    page,
    history,
    future,
    commit,
    restore,
    clear,
  };
});
