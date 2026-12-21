<script setup lang="ts">
import ScanDialog from "./ScanDialog.vue";
import CompareDialog from "./CompareDialog.vue";
import SupportPanel from "./SupportPanel.vue";
import { supportLinks } from "./support";
import LanguageButton from "./LanguageButton.vue";
import { t } from "./i18n";
import { draftLabel, readDraft, writeDraft, deleteDraft } from "./draft";
import { dragGroup, resizeImage } from "./geometry";
import { artwork } from "./art";
import InstallApp from "./InstallApp.vue";
import Welcome from "./Welcome.vue";
import PageList from "./PageList.vue";
import {
  toRaw,
  ref,
  shallowRef,
  computed,
  nextTick,
  watch,
  onUnmounted,
} from "vue";
import {
  Search,
  Camera,
  CircleHelp,
  Coffee,
  History,
  FileDown,
  LockKeyhole,
  Moon,
  Sun,
  PanelRight,
  Download,
  X,
  Undo2,
  Redo2,
  TextCursorInput,
  Type,
  Highlighter,
  Pencil,
  Signature,
  ImagePlus,
  FilePlus2,
  Trash2,
  RotateCw,
  ChevronLeft,
  ChevronRight,
  Minus,
  Plus,
  ArrowUp,
  ArrowDown,
  Check,
  PanelLeft,
  Square,
  Ellipsis,
  ListChecks,
  Columns2,
  LayoutGrid,
  ScanText,
} from "@lucide/vue";
import { engine, measure, prepareEngine } from "./engine";
import { useDocument } from "./document";
import { storeToRefs } from "pinia";
import { usePreview } from "./usePreview";
import {
  message,
  families,
  type Page,
  type Mark,
  type Line,
  type Photo,
  type Point,
  type Movable,
  type Rectangle,
  type TextMark,
  type Source,
} from "./model";
import FormDialog from "./FormDialog.vue";
import SignatureDialog from "./SignatureDialog.vue";
import ExportDialog from "./ExportDialog.vue";
import OcrDialog from "./OcrDialog.vue";

import type { ToolPage } from "./tools";
defineProps<{ landing?: ToolPage }>();
const webBuild = import.meta.env.MODE !== "offline";
const formDialog = ref<InstanceType<typeof FormDialog>>();
const signatureDialog = ref<InstanceType<typeof SignatureDialog>>();
function openFields(i = 0) {
  if (!render.value || !finishEdit()) return;
  formDialog.value?.open(render.value.fields, i);
}
const comparison = ref<InstanceType<typeof CompareDialog>>();
const more = ref<HTMLDialogElement>();
const store = useDocument();
const { sources, history, future, pages, index, page, title } =
  storeToRefs(store);
const { commit } = store;
const support = ref<InstanceType<typeof SupportPanel>>();
const providers = webBuild
  ? supportLinks({
      paypal: import.meta.env.VITE_PAYPAL_ME_URL,
      mercadoPago: import.meta.env.VITE_MERCADO_PAGO_URL,
      sponsors: import.meta.env.VITE_GITHUB_SPONSORS_URL,
    })
  : [];
const scanner = ref<InstanceType<typeof ScanDialog>>();
const exporting = ref<InstanceType<typeof ExportDialog>>(),
  ocr = ref<InstanceType<typeof OcrDialog>>();
const err = ref(""),
  busy = ref(""),
  selected = ref<number[]>([]),
  tool = ref("edit"),
  zoom = ref(100),
  side = ref(false);
const pdfInput = ref<HTMLInputElement>(),
  imageInput = ref<HTMLInputElement>(),
  surface = ref<HTMLElement>(),
  panel = ref(true),
  field = ref<HTMLTextAreaElement>(),
  workspace = ref<HTMLElement>();
type Stroke = {
  kind: string;
  x: number;
  y: number;
  i: number;
  points: Point[];
  color: string;
  width: number;
  rect?: Rectangle;
  next?: Mark[];
  guideX?: boolean;
  guideY?: boolean;
};
const render = usePreview(page, sources, fail),
  edit = ref<{
    mark: TextMark;
    i: number;
    error: string;
    initial: string;
  } | null>(null),
  stroke = shallowRef<Stroke | null>(null),
  picked = ref(-1),
  ink = ref("#1255a2");
const tools = [
  ["edit", "Editar", TextCursorInput],
  ["text", "Texto", Type],
  ["image", "Imagen", ImagePlus],
  ["highlight", "Resaltar", Highlighter],
  ["ink", "Dibujar", Pencil],
  ["sign", "Firmar", Signature],
  ["cover", "Cubrir", Square],
] as const;
const tips: Record<string, string> = {
  cover:
    "Arrastra para cubrir con blanco. El contenido original sigue siendo recuperable.",
  edit: "Pulsa una línea para cambiarla o arrastra un elemento añadido para moverlo.",
  text: "Pulsa en la hoja para colocar otro texto.",
  image: "Arrastra la imagen para moverla.",
  highlight: "Arrastra para resaltar una zona.",
  ink: "Dibuja sobre la página.",
  sign: "Dibuja en la página o abre Mis firmas para crear una firma que puedas volver a usar.",
};
const visibleLines = computed(
  () =>
    render.value?.lines.filter(
      (l) =>
        !page.value.marks.some(
          (m) => m.type === "text" && m.original?.id === l.id,
        ),
    ) || [],
);
const selection = computed(() => page.value?.marks[picked.value]);
const odd = computed(() => page.value?.rotation % 180 !== 0);
const ratio = computed(() =>
  render.value ? render.value!.width / render.value!.height : 1,
);
const sheetStyle = computed(() => ({
  width: zoom.value + "%",
  aspectRatio: odd.value ? 1 / ratio.value : ratio.value,
}));
const surfaceStyle = computed(() => ({
  width: (odd.value ? ratio.value : 1) * 100 + "%",
  height: (odd.value ? 1 / ratio.value : 1) * 100 + "%",
  transform: "translate(-50%,-50%) rotate(" + page.value.rotation + "deg)",
}));
function fail(e: unknown) {
  err.value = e instanceof Error ? message(e) : String(e);
}
watch(page, (p, prev) => {
  if (p?.key !== prev?.key) {
    picked.value = -1;
    selected.value = [];
    if (workspace.value) workspace.value!.scrollTop = 0;
  }
});
function undo(redo = false) {
  if (edit.value) return;
  store.restore(redo);
  picked.value = -1;
  selected.value = [];
}
function marks(next: Mark[], label = "Editar elemento") {
  const changed = { ...page.value, marks: next };
  commit(
    pages.value.map((p) => (p === page.value ? changed : p)),
    index.value,
    label,
  );
}
function removeMark(i: number) {
  const list = page.value.marks.slice();
  if (list[i].type === "text" && list[i].original)
    list[i] = { ...list[i], text: "" };
  else list.splice(i, 1);
  marks(list);
  picked.value = -1;
  selected.value = [];
}
function action(name: string) {
  if (!finishEdit()) return;
  if (narrow.matches) side.value = false;
  picked.value = -1;
  selected.value = [];
  err.value = "";
  if (name === "image") {
    imageInput.value!.click();
    return;
  }
  tool.value = name;
  if (name === "text") newText(...center());
}
function center(): Point {
  const outer = workspace.value!.getBoundingClientRect(),
    inner = surface.value!.getBoundingClientRect();
  return point({
    clientX:
      (Math.max(inner.left, outer.left) + Math.min(inner.right, outer.right)) /
      2,
    clientY:
      (Math.max(inner.top, outer.top) + Math.min(inner.bottom, outer.bottom)) /
      2,
  });
}
async function open(files: (File | "demo")[]) {
  if (!files.length || busy.value) return;
  busy.value = "Preparando el editor…";
  err.value = "";
  try {
    await prepareEngine();
    busy.value = "Abriendo PDF…";
    const add: Page[] = [],
      docs: Source[] = [];
    for (const f of files) {
      const image = f !== "demo" && /image\/(png|jpeg|webp)/.test(f.type);
      const src = await engine.load(
        f === "demo"
          ? await artwork()
          : image
            ? await photoBytes(f)
            : new Uint8Array(await f.arrayBuffer()),
        f === "demo" ? "demo" : image ? "image" : "pdf",
      );
      const n = sources.value.length + docs.length;
      docs.push(src);
      for (let i = 0; i < src.count; i++)
        add.push({
          source: n,
          index: i,
          key: n + "-" + i,
          rotation: 0,
          marks: [],
        });
    }
    await engine.render(docs[0], add[0], 100, false);
    sources.value = [...sources.value, ...docs];
    if (narrow.matches) side.value = false;
    if (!pages.value.length) {
      title.value =
        files[0] === "demo"
          ? "Patagonia.pdf"
          : files[0].name.replace(/\.(png|webp|jpe?g)$/i, ".pdf");
      pages.value = add;
    } else
      commit([...pages.value, ...add], pages.value.length, "Unir archivos");
    const id = pending.value;
    pending.value = "edit";
    await nextTick();
    if (id === "ocr") ocr.value?.open();
    if (["compress", "watermark", "number", "word", "protect"].includes(id))
      exportMenu(id);
    if (id === "split") exportMenu("range");
    if (id === "replace") openSearch();
    if (id === "sign") action("sign");
    if (id === "merge" && files.length === 1)
      toast("Usa «Unir PDF» para añadir el siguiente documento.");
  } catch (e) {
    fail("No se pudo abrir el PDF. " + message(e));
  } finally {
    busy.value = "";
    pdfInput.value!.value = "";
  }
}
const closing = ref<HTMLDialogElement>();
function close() {
  closing.value?.close();
  store.clear();
  edit.value = null;
  autosave.value = false;
  panel.value = !narrow.matches;
  index.value = 0;
  tool.value = "edit";
  err.value = "";
  zoom.value = 100;
  picked.value = -1;
  selected.value = [];
}
function movePage(from: number, to: number) {
  if (edit.value || to < 0 || to >= pages.value.length || from === to) return;
  const list = pages.value.slice();
  list.splice(to, 0, ...list.splice(from, 1));
  commit(list, to, "Reordenar páginas");
}
function rotate() {
  commit(
    pages.value.map((p) =>
      p === page.value ? { ...p, rotation: (p.rotation + 90) % 360 } : p,
    ),
    index.value,
    "Girar página",
  );
}
function newText(x: number, y: number) {
  // Keep a second insertion from obscuring the previous one.
  const limit = render.value!.height - 24;
  for (let n = 0; n < 12 && y < limit; n++) {
    const occupied = page.value.marks.find(
      (a) =>
        a.type === "text" &&
        a.text &&
        x >= a.x - 5 &&
        x < a.x + a.w &&
        Math.abs(y + 12 - a.y) < a.h,
    );
    if (occupied?.type !== "text") break;
    y += occupied.h + 4;
  }
  show({
    type: "text",
    w: 0,
    h: 0,
    x: Math.max(4, x - 5),
    y: Math.min(render.value!.height - 5, y + 12),
    text: "",
    size: 16,
    face: "Helvetica",
    color: "#152d37",
  });
}
async function show(mark: TextMark, i = -1) {
  if (!finishEdit()) return;
  picked.value = -1;
  edit.value = {
    mark: { ...mark },
    i,
    error: "",
    initial: JSON.stringify(mark),
  };
  panel.value = true;
  await nextTick();
  await nextTick();
  field.value!.focus();
  field.value!.select();
  if (narrow.matches) field.value!.scrollIntoView({ block: "center" });
}
function setText(erase = false) {
  if (!edit.value) return true;
  const { mark, i } = edit.value;
  if (
    !erase &&
    (i >= 0 || mark.original) &&
    JSON.stringify(mark) === edit.value.initial
  ) {
    edit.value = null;
    return true;
  }
  try {
    const t = { ...toRaw(mark), text: erase ? "" : mark.text.trim() };
    if (!erase && !t.text) throw Error("Escribe el texto o usa Eliminar.");
    if (!erase && !(t.size >= 1 && t.size <= 500))
      throw Error("El tamaño debe estar entre 1 y 500 pt.");
    if (!erase) {
      const rows = t.text.split("\n");
      if (t.original && rows.length > 1)
        throw Error("Edita una línea a la vez.");
      let w = 0;
      for (const row of rows) w = Math.max(w, measure(row, t.face, t.size));
      const h = rows.length * t.size * 1.2;
      const limit = t.original
        ? render.value!.width - t.x
        : render.value!.width;
      if (w > limit || h > render.value!.height)
        throw Error(
          "El texto no cabe en la hoja. Reduce su tamaño o acórtalo.",
        );
      t.w = Math.max(2, w);
      t.h = h;
      if (!t.original) {
        t.x = Math.max(0, Math.min(t.x, render.value!.width - w));
        t.y = Math.max(
          t.size * 0.94,
          Math.min(t.y, render.value!.height - h + t.size * 0.94),
        );
      }
    }
    const list = page.value.marks.slice();
    if (erase && !t.original) list.splice(i, 1);
    else if (i < 0) list.push(t);
    else list[i] = t;
    marks(
      list,
      erase ? "Eliminar texto" : t.original ? "Cambiar texto" : "Añadir texto",
    );
    picked.value = -1;
    selected.value = [];
    tool.value = "edit";
    edit.value = null;
    return true;
  } catch (e) {
    if (edit.value) edit.value.error = message(e);
    else fail(e);
    return false;
  }
}
function point(e: { clientX: number; clientY: number }): Point {
  const r = surface.value!.getBoundingClientRect(),
    x = (e.clientX - r.left) / r.width,
    y = (e.clientY - r.top) / r.height;
  const [a, b] = [
    [x, y],
    [y, 1 - x],
    [1 - x, 1 - y],
    [1 - y, x],
  ][page.value.rotation / 90];
  return [
    Math.max(0, Math.min(1, a)) * render.value!.width,
    Math.max(0, Math.min(1, b)) * render.value!.height,
  ];
}
function box(m: Mark | Line | { box: number[] }) {
  const { width, height } = render.value!;
  const [x, y, r, b] =
    "box" in m
      ? m.box
      : "w" in m
        ? [
            m.x,
            m.y - (m.type === "text" ? m.size * 0.94 : 0),
            m.x + m.w,
            m.y - (m.type === "text" ? m.size * 0.94 : 0) + m.h,
          ]
        : [0, 0, 0, 0];
  return {
    left: (x / width) * 100 + "%",
    top: (y / height) * 100 + "%",
    width: ((r - x) / width) * 100 + "%",
    height: ((b - y) / height) * 100 + "%",
  };
}
async function photoBytes(file: File) {
  if (file.type !== "image/webp")
    return new Uint8Array(await file.arrayBuffer());
  const bitmap = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0);
  bitmap.close();
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r));
  if (!blob) throw Error("No se pudo convertir la imagen.");
  return new Uint8Array(await blob!.arrayBuffer());
}
async function addImage(e: Event) {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  input.value = "";
  await placeImage(file);
}
async function placeImage(file: Blob, signature = false) {
  const target = page.value.key;
  try {
    const bitmap = await createImageBitmap(file);
    const s = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * s));
    canvas.height = Math.max(1, Math.round(bitmap.height * s));
    canvas
      .getContext("2d")!
      .drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve),
    );
    const bytes = new Uint8Array(await blob!.arrayBuffer());
    if (page.value?.key !== target || !render.value) return;
    const factor = Math.min(
      (render.value!.width * 0.32) / canvas.width,
      (render.value!.height * 0.32) / canvas.height,
    );
    const w = canvas.width * factor,
      h = canvas.height * factor,
      [x, y] = center();
    const m = constrain({
      type: "image",
      signature,
      bytes,
      w,
      h,
      x: x - w / 2,
      y: y - h / 2,
    });
    marks([...page.value.marks, m], signature ? "Firmar" : "Insertar imagen");
    tool.value = "edit";
    picked.value = page.value.marks.length - 1;
    selected.value = [picked.value];
  } catch (e) {
    fail("No se pudo insertar la imagen. " + message(e));
  }
}
function constrain(m: Photo) {
  const offset = 0;
  return {
    ...m,
    x: Math.max(0, Math.min(m.x, render.value!.width - m.w)),
    y: Math.max(offset, Math.min(m.y, render.value!.height - m.h + offset)),
  };
}
function changeImage(factor: number) {
  const m = selection.value;
  if (
    m?.type !== "image" ||
    m.w * factor > render.value!.width ||
    m.h * factor > render.value!.height ||
    m.w * factor < 5
  )
    return;
  marks(
    page.value.marks.map((a) =>
      a === m ? constrain({ ...m, w: m.w * factor, h: m.h * factor }) : a,
    ),
  );
}
function begin(e: PointerEvent, i = -1, resize = false) {
  if (edit.value) {
    finishEdit();
    return;
  }
  if (!e.isPrimary || e.button !== 0) return;
  err.value = "";
  if (i >= 0 && e.shiftKey && !resize) {
    selected.value = selected.value.includes(i)
      ? selected.value.filter((n) => n !== i)
      : [...selected.value, i];
    picked.value = selected.value.at(-1) ?? -1;
    return;
  }
  if (!selected.value.includes(i) || resize) selected.value = i < 0 ? [] : [i];
  picked.value = i;
  const [x, y] = point(e);
  if (i < 0 && tool.value === "edit") return;
  const kind = resize ? "resize" : i >= 0 ? "move" : tool.value;
  surface.value!.setPointerCapture(e.pointerId);
  stroke.value = {
    kind,
    x,
    y,
    i,
    points: [[x, y]],
    color: ink.value,
    width: kind === "sign" ? 1.5 : 2.5,
  };
}
function draw(e: PointerEvent) {
  const d = stroke.value;
  if (!d || !e.isPrimary) return;
  const [x, y] = point(e);
  if (d.kind === "resize") {
    const next = page.value.marks.slice();
    if (next[d.i].type === "image")
      next[d.i] = resizeImage(next[d.i] as Photo, x, y, render.value!);
    stroke.value = { ...d, next };
  } else if (d.kind === "move") {
    if (Math.hypot(x - d.x, y - d.y) > 2 || d.next)
      stroke.value = {
        ...d,
        ...dragGroup(
          page.value.marks,
          selected.value,
          x - d.x,
          y - d.y,
          render.value!,
          !e.altKey,
        ),
      };
  } else if (["highlight", "cover"].includes(d.kind)) {
    stroke.value = {
      ...d,
      rect: {
        type: d.kind === "cover" ? "cover" : "highlight",
        x: Math.min(d.x, x),
        y: Math.min(d.y, y),
        w: Math.abs(d.x - x),
        h: Math.abs(d.y - y),
      },
    };
  } else if (d.kind !== "text")
    stroke.value = { ...d, points: [...d.points, [x, y]] };
}
function finish(e: PointerEvent) {
  if (!stroke.value || !e.isPrimary) return;
  draw(e);
  const d = stroke.value;
  stroke.value = null;
  try {
    if (d.kind === "text") {
      newText(d.x, d.y);
      return;
    }
    if (d.kind === "move" || d.kind === "resize") {
      const a = page.value.marks[d.i];
      if (d.next)
        marks(d.next, d.kind === "move" ? "Mover selección" : "Cambiar tamaño");
      else if (a.type === "text" && selected.value.length === 1) show(a, d.i);
      return;
    }
    if (d.rect) {
      if (d.rect.w > 1 && d.rect.h > 1)
        marks(
          [...page.value.marks, d.rect],
          d.kind === "cover" ? "Cubrir" : "Resaltar",
        );
    } else
      marks(
        [
          ...page.value.marks,
          { type: "ink", points: d.points, width: d.width, color: d.color },
        ],
        d.kind === "sign" ? "Firmar" : "Dibujar",
      );
  } catch (e) {
    fail(e);
  }
}
function removeSelected() {
  const next = page.value.marks.flatMap((m, i) =>
    !selected.value.includes(i)
      ? [m]
      : m.type === "text" && m.original
        ? [{ ...m, text: "" }]
        : [],
  );
  marks(next, "Eliminar selección");
  selected.value = [];
  picked.value = -1;
}
function key(e: KeyboardEvent) {
  if (
    !pages.value.length ||
    closing.value?.open ||
    document.querySelector("dialog[open]") ||
    busy.value ||
    (e.target as Element)?.matches?.("input,textarea,select")
  )
    return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
    e.preventDefault();
    undo(e.shiftKey);
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
    e.preventDefault();
    exportMenu();
  }
  if (e.key === "Delete" && selected.value.length && !edit.value) {
    removeSelected();
    return;
  }
  if (e.key === "Escape") {
    edit.value = null;
    picked.value = -1;
    selected.value = [];
    stroke.value = null;
    tool.value = "edit";
  }
}
const narrow = import.meta.env.SSR
  ? { matches: false }
  : window.matchMedia("(max-width:850px)");
function syncSide() {
  more.value?.close();
  side.value = !narrow.matches;
  panel.value = !narrow.matches || !!edit.value;
}
if ("addEventListener" in narrow) {
  const media = narrow;
  media.addEventListener("change", syncSide);
  window.addEventListener("keydown", key);
  onUnmounted(() => {
    media.removeEventListener("change", syncSide);
    window.removeEventListener("keydown", key);
  });
  syncSide();
}
function onDrop(files: File[], id: string) {
  pending.value = id;
  open(files);
}
const pending = ref("edit"),
  help = ref<HTMLDialogElement>(),
  search = ref<HTMLDialogElement>(),
  query = ref(""),
  replacement = ref(""),
  finding = ref(""),
  log = ref<HTMLDialogElement>(),
  notification = ref(""),
  dark = ref(false);
const autosave = ref(false),
  draft = ref<string>();
panel.value = !narrow.matches;
let timer: ReturnType<typeof setTimeout>;
function toast(text: string) {
  notification.value = text;
  clearTimeout(timer);
  timer = setTimeout(() => (notification.value = ""), 3400);
}
function pick(id: string) {
  if (!finishEdit()) return;
  if (id === "scan") {
    pending.value = "edit";
    scanner.value?.open();
    return;
  }
  pending.value = id;
  pdfInput.value!.accept =
    id === "photos"
      ? "image/png,image/jpeg,image/webp"
      : id === "edit" || id === "merge" || id === "ocr"
        ? "application/pdf,.pdf,image/png,image/jpeg,image/webp"
        : "application/pdf,.pdf";
  pdfInput.value!.click();
}
function finishEdit() {
  if (!edit.value) return true;
  if (
    !edit.value.mark.text.trim() &&
    edit.value.i < 0 &&
    !edit.value.mark.original
  ) {
    edit.value = null;
    return true;
  }
  return setText();
}
function navigate(i: number) {
  if (!finishEdit()) return;
  index.value = i;
  if (narrow.matches) side.value = false;
}
function demoClick() {
  pending.value = "edit";
  open(["demo"]);
}
function askClose() {
  if (!finishEdit()) return;
  if (history.value.length) closing.value!.showModal();
  else close();
}
function exportMenu(value = "all") {
  if (!finishEdit()) return;
  exporting.value?.open(value);
}
function openSearch() {
  if (!finishEdit()) return;
  finding.value = "";
  search.value!.showModal();
}
const replacing = ref(false);
async function replace() {
  if (replacing.value) return;
  replacing.value = true;
  try {
    const { list, count } = await engine.replaceText(
      sources.value,
      pages.value,
      query.value,
      replacement.value,
    );
    if (!count) {
      finding.value = "No hay coincidencias exactas.";
      return;
    }
    commit(list, index.value, "Reemplazar texto");
    search.value!.close();
    toast("Reemplazos realizados: " + count);
  } catch (e) {
    finding.value = message(e);
  } finally {
    replacing.value = false;
  }
}
function jump(i: number) {
  while (history.value.length > i) undo();
}
function onFieldKey(e: KeyboardEvent) {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
    e.preventDefault();
    exportMenu();
    return;
  }
  if (e.isComposing) return;
  if (e.key === "Escape") {
    e.preventDefault();
    edit.value = null;
  } else if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    setText();
  }
}
const inlineStyle = computed(() => {
  if (!edit.value || !render.value) return {};
  const m = edit.value.mark,
    w = render.value!.width,
    h = render.value!.height;
  const size = Math.min(500, Math.max(1, Number(m.size) || 12));
  const face = m.face;
  return {
    left: (100 * m.x) / w + "%",
    top: Math.max(0, (100 * (m.y - size * 0.94)) / h) + "%",
    width: (100 * (w - m.x)) / w + "%",
    height:
      (Math.max(size * 1.25 * m.text.split("\n").length, 15) / h) * 100 + "%",
    fontSize: (100 * size) / w + "cqw",
    fontFamily: face.startsWith("Times")
      ? "Times New Roman,serif"
      : face.startsWith("Courier")
        ? "monospace"
        : "Arial,sans-serif",
    fontWeight: face.includes("Bold") ? 700 : 400,
    fontStyle: /Italic|Oblique/.test(face) ? "italic" : "normal",
    color: m.color,
  };
});
async function storeSession() {
  if (!autosave.value || !page.value) return;
  const value = {
    title: title.value,
    pages: pages.value,
    sources: sources.value.slice(),
    index: index.value,
  };
  try {
    await writeDraft(value);
    draft.value = value.title;
  } catch {
    autosave.value = false;
    fail("No se pudo guardar en este navegador. Descarga una copia.");
  }
}
function switchSave() {
  if (
    !autosave.value &&
    draft.value &&
    !confirm(t("¿Reemplazar el borrador local anterior?"))
  )
    return;
  autosave.value = !autosave.value;
  if (autosave.value) storeSession();
  else discard();
}
async function discard() {
  busy.value = "Borrando copia local…";
  try {
    await deleteDraft();
    draft.value = undefined;
  } catch {
    fail("No se pudo eliminar el borrador.");
  } finally {
    busy.value = "";
  }
}
async function resume() {
  if (!draft.value || busy.value) return;
  busy.value = "Preparando el editor…";
  err.value = "";
  try {
    const [saved] = await Promise.all([readDraft(), prepareEngine()]);
    if (!saved) {
      draft.value = undefined;
      throw Error("El borrador ya no está disponible en este navegador.");
    }
    sources.value = saved.sources;
    pages.value = saved.pages;
    index.value = saved.index;
    title.value = saved.title;
    autosave.value = true;
  } catch (e) {
    fail(e);
  } finally {
    busy.value = "";
  }
}
watch(pages, storeSession);
if (!import.meta.env.SSR)
  draftLabel()
    .then((d) => (draft.value = d))
    .catch(() => {});
watch(dark, (d) => document.documentElement.classList.toggle("dark", d));
</script>
<template>
  <input
    ref="pdfInput"
    type="file"
    accept="application/pdf,.pdf,image/png,image/jpeg,image/webp"
    multiple
    hidden
    @change="open(Array.from(($event.target as HTMLInputElement).files || []))"
  />
  <input
    ref="imageInput"
    type="file"
    accept="image/jpeg,image/png,image/webp"
    hidden
    @change="addImage"
  />
  <header :class="{ editor: page }">
    <a
      class="logo"
      :href="page || !landing ? '#' : '/'"
      :aria-label="page ? t('Cerrar documento') : t('Papira, inicio')"
      @click="page && ($event.preventDefault(), askClose())"
    >
      <svg viewBox="0 0 44 44" aria-hidden="true">
        <path d="M3 9 38 2 26 39 15 24 7 28Z" fill="#ff694c" />
        <path d="M3 9 38 2 15 24Z" fill="#ff937b" />
        <path d="M15 24 38 2 18 30 12 39Z" fill="#a83023" />
        <path d="m15 24 11 15 6-20 6-17Z" fill="#f85231" /></svg
      >Papira
    </a>
    <template v-if="page">
      <strong :title="title">{{ title }}</strong>
      <div class="group">
        <button
          :title="t('Deshacer')"
          :disabled="!history.length || !!edit"
          @click="undo()"
        >
          <Undo2 />
        </button>
        <button
          :title="t('Rehacer')"
          :disabled="!future.length || !!edit"
          @click="undo(true)"
        >
          <Redo2 />
        </button>
        <button
          :title="t('Historial')"
          @click="finishEdit() && log?.showModal()"
        >
          <History />
        </button>
      </div>
      <button
        class="compare-editor"
        :title="t('Comparar PDF')"
        @click="finishEdit() && comparison?.open(true)"
      >
        <Columns2 />{{ t("Comparar") }}
      </button>
      <button class="primary" @click="exportMenu()">
        <Download />{{ t("Descargar") }}
      </button>
      <button :title="t('Cerrar PDF')" @click="askClose"><X /></button>
    </template>
    <template v-else>
      <button class="navlink" @click="demoClick">{{ t("Ver ejemplo") }}</button>
      <a
        class="navlink jump-tools"
        href="#tools"
        :aria-label="t('Herramientas')"
        ><LayoutGrid /><span>{{ t("Herramientas") }}</span></a
      >
    </template>
    <SupportPanel
      v-if="providers.length"
      ref="support"
      :providers="providers"
      :editing="!!page"
    />
    <InstallApp v-if="webBuild" :hidden="!!page" />
    <LanguageButton />
    <button
      class="theme"
      :title="dark ? t('Modo claro') : t('Modo oscuro')"
      @click="dark = !dark"
    >
      <Sun v-if="dark" /><Moon v-else />
    </button>
    <button class="help" :title="t('Ayuda')" @click="help?.showModal()">
      <CircleHelp /><span v-if="!page">{{ t("Ayuda") }}</span>
    </button>
  </header>
  <div class="notice" v-if="notification" role="status">
    {{ t(notification) }}
  </div>
  <div v-if="err" role="alert">
    {{ t(err)
    }}<button @click="err = ''" :aria-label="t('Cerrar aviso')"><X /></button>
  </div>
  <div v-if="busy" class="busy" role="status">{{ t(busy) }}</div>
  <Welcome
    v-if="!page"
    :draft="draft"
    :landing="landing"
    @discard="discard"
    @resume="resume"
    @demo="demoClick"
    @drop="onDrop"
    @open="pick"
    @compare="comparison?.open()"
  />
  <article v-else>
    <nav :aria-label="t('Herramientas del editor')">
      <button
        :title="t('Páginas')"
        :aria-expanded="side"
        @click="
          side = !side;
          if (narrow.matches) panel = false;
        "
      >
        <PanelLeft />
      </button>
      <div class="tools">
        <button
          v-for="([id, label, icon], i) in tools"
          :class="{ secondary: i >= 3 }"
          :key="id"
          :disabled="!render"
          :aria-pressed="tool === id"
          @click="action(id)"
        >
          <component :is="icon" />{{ t(label) }}
        </button>
        <button
          class="secondary"
          :title="t('Reconocer texto en español')"
          @click="finishEdit() && ocr?.open()"
        >
          <ScanText />OCR
        </button>
        <button class="secondary" @click="openSearch">
          <Search />{{ t("Reemplazar") }}
        </button>
        <button
          class="more-tools"
          :class="{ active: tools.slice(3).some(([id]) => id === tool) }"
          aria-haspopup="dialog"
          :aria-label="t('Más herramientas')"
          @click="more?.showModal()"
        >
          <Ellipsis />{{ t("Más") }}
        </button>
      </div>
      <button
        :title="t('Propiedades')"
        :aria-expanded="panel"
        @click="
          panel = !panel;
          if (narrow.matches) side = false;
        "
      >
        <PanelRight />
      </button>
    </nav>
    <div class="body">
      <aside class="pages" v-if="side">
        <div class="heading">
          <h3>
            {{ t("Páginas") }} <small>{{ pages.length }}</small>
          </h3>
          <button :title="t('Ocultar páginas')" @click="side = false">
            <X />
          </button>
        </div>
        <PageList :disabled="!!edit" @navigate="navigate" @move="movePage" />
        <div class="group">
          <button
            :title="t('Subir página')"
            :disabled="!index || !!edit"
            @click="movePage(index, index - 1)"
          >
            <ArrowUp /></button
          ><button
            :title="t('Bajar página')"
            :disabled="index === pages.length - 1 || !!edit"
            @click="movePage(index, index + 1)"
          >
            <ArrowDown />
          </button>
          <button :title="t('Girar página')" :disabled="!!edit" @click="rotate">
            <RotateCw />
          </button>
          <button
            :title="t('Eliminar página')"
            :disabled="pages.length === 1 || !!edit"
            @click="
              commit(
                pages.filter((p) => p !== page),
                Math.min(index, pages.length - 2),
                'Eliminar página',
              )
            "
          >
            <Trash2 />
          </button>
        </div>
        <button class="border" @click="pick('merge')">
          <FilePlus2 />{{ t("Unir PDF") }}
        </button>
        <button class="border" @click="pick('scan')">
          <Camera />{{ t("Escanear") }}
        </button>
      </aside>
      <div class="stage">
        <button
          v-if="tool === 'sign'"
          class="form-strip"
          :disabled="!render"
          @click="signatureDialog?.open()"
        >
          <Signature />{{ t("Crear o usar firma guardada") }}
        </button>
        <button
          v-else-if="render?.fields.length && tool === 'edit' && !edit"
          class="form-strip"
          @click="openFields()"
        >
          <ListChecks />{{ t("Rellenar formulario · Página") }} {{ index + 1 }}
        </button>
        <div class="workspace" ref="workspace">
          <div class="pad" v-if="render">
            <div class="sheet" :style="sheetStyle">
              <div
                class="surface"
                ref="surface"
                :style="surfaceStyle"
                :class="{ drawing: tool !== 'edit' }"
                @pointerdown="begin($event)"
                @pointermove="draw"
                @pointerup="finish"
                @pointercancel="stroke = null"
              >
                <img
                  :src="render.src"
                  draggable="false"
                  :alt="t('Vista de la página')"
                />
                <template v-if="tool === 'edit'">
                  <button
                    v-for="l in visibleLines"
                    :key="'l' + l.id"
                    :title="l.text"
                    class="hit"
                    :style="box(l)"
                    @pointerdown.stop
                    @click="
                      show({ ...l, type: 'text', original: l, w: 0, h: 0 })
                    "
                  ></button>
                  <button
                    v-for="(field, i) in render.fields"
                    :key="'field' + i"
                    class="form-field"
                    :style="box(field)"
                    :title="
                      t('Rellenar') +
                      ' ' +
                      field.label +
                      (field.kind === 'radio' ? ' · ' + field.option : '')
                    "
                    @pointerdown.stop
                    @click="openFields(i)"
                  />
                  <template v-for="(m, i) in page.marks" :key="'a' + i">
                    <button
                      v-if="m.type === 'image' || (m.type === 'text' && m.text)"
                      class="hit added"
                      :class="{ selected: selected.includes(i) }"
                      :title="
                        m.type === 'text'
                          ? m.text
                          : m.signature
                            ? t('Firma')
                            : t('Imagen')
                      "
                      :style="box(m)"
                      @pointerdown.stop="begin($event, i)"
                      @click.stop="
                        !$event.detail && m.type === 'text' && show(m, i)
                      "
                    ></button>
                    <button
                      v-if="
                        m.type === 'image' &&
                        selected.length === 1 &&
                        selected[0] === i
                      "
                      class="resize"
                      :title="t('Ajustar tamaño')"
                      :style="{
                        left: ((m.x + m.w) / render.width) * 100 + '%',
                        top: ((m.y + m.h) / render.height) * 100 + '%',
                      }"
                      @pointerdown.stop="begin($event, i, true)"
                    />
                  </template>
                </template>
                <template v-if="stroke?.next">
                  <div
                    v-for="id in selected"
                    :key="id"
                    class="ghost"
                    :style="box(stroke.next[id])"
                  />
                  <div v-if="stroke.guideX" class="line x" />
                  <div v-if="stroke.guideY" class="line y" />
                </template>
                <svg
                  class="ink"
                  v-if="stroke"
                  :viewBox="[0, 0, render.width, render.height].join(' ')"
                >
                  <polyline
                    :points="stroke.points.map((a) => a.join(',')).join(' ')"
                    fill="none"
                    :stroke="stroke.color"
                    :stroke-width="stroke.width"
                    stroke-linecap="round"
                  />
                  <rect
                    v-if="stroke.rect"
                    :x="stroke.rect.x"
                    :y="stroke.rect.y"
                    :width="stroke.rect.w"
                    :height="stroke.rect.h"
                    :fill="stroke.kind === 'cover' ? 'white' : '#ffcc005c'"
                  />
                </svg>
                <textarea
                  v-if="edit"
                  class="inline"
                  ref="field"
                  v-model="edit.mark.text"
                  :placeholder="t('Escribe aquí')"
                  spellcheck="false"
                  :aria-label="t('Texto')"
                  :style="inlineStyle"
                  @pointerdown.stop
                  @keydown="onFieldKey"
                />
              </div>
            </div>
          </div>
        </div>
        <div class="bottom">
          <button
            :title="t('Página anterior')"
            :disabled="!index"
            @click="navigate(index - 1)"
          >
            <ChevronLeft />
          </button>
          {{ index + 1 }} {{ t("de") }} {{ pages.length
          }}<button
            :title="t('Página siguiente')"
            :disabled="index === pages.length - 1"
            @click="navigate(index + 1)"
          >
            <ChevronRight />
          </button>
          <span class="divider" /><button
            :title="t('Alejar')"
            :disabled="zoom <= 50"
            @click="zoom -= 25"
          >
            <Minus /></button
          ><button :title="t('Restablecer')" @click="zoom = 100">
            {{ zoom }}%</button
          ><button
            :title="t('Acercar')"
            :disabled="zoom >= 250"
            @click="zoom += 25"
          >
            <Plus />
          </button>
        </div>
      </div>
      <aside v-if="panel" class="props">
        <div class="heading">
          <h3>{{ edit ? t("Propiedades de texto") : t("Propiedades") }}</h3>
          <button :title="t('Ocultar propiedades')" @click="panel = false">
            <X />
          </button>
        </div>
        <div v-if="edit" class="editing">
          <label
            >{{ t("Fuente")
            }}<select v-model="edit.mark.face">
              <option v-for="f in families" :key="f">{{ f }}</option>
            </select></label
          >
          <div class="format">
            <label
              >{{ t("Tamaño (pt)")
              }}<input
                type="number"
                min="1"
                max="500"
                step=".5"
                v-model.number="edit.mark.size" /></label
            ><label
              >{{ t("Color") }}<input type="color" v-model="edit.mark.color"
            /></label>
          </div>
          <p class="error" v-if="edit.error">{{ t(edit.error) }}</p>
          <p v-else>
            {{
              edit.mark.original
                ? t(
                    "Se usa la fuente original si sus caracteres son compatibles. Si no, se aproxima el estilo y el ancho.",
                  )
                : t("Usa Mayús + Enter para añadir otra línea.")
            }}
          </p>
          <div class="actions">
            <button class="border" @click="edit = null">
              {{ t("Cancelar") }}</button><button
              class="primary"
              @click="setText()"
            >
              <Check />{{ t("Aplicar") }}
            </button>
          </div>
          <button
            v-if="edit.mark.original || edit.i >= 0"
            class="delete"
            @click="setText(true)"
          >
            <Trash2 />{{ t("Eliminar texto") }}
          </button>
        </div>
        <template v-else>
          <div class="propBlock" v-if="selected.length > 1">
            <h4>{{ selected.length }} {{ t("elementos") }}</h4>
            <p>
              {{
                t(
                  "Arrastra la selección para moverla. Pulsa Esc para soltarla.",
                )
              }}
            </p>
            <button class="delete" @click="removeSelected">
              <Trash2 />{{ t("Eliminar selección") }}
            </button>
          </div>
          <div class="propBlock" v-else-if="selection?.type === 'image'">
            <h4>{{ selection.signature ? t("Firma") : t("Imagen") }}</h4>
            <p>{{ t("Arrastra la imagen para moverla.") }}</p>
            <button :title="t('Reducir')" @click="changeImage(0.8)">
              <Minus /></button
            ><button :title="t('Ampliar')" @click="changeImage(1.2)">
              <Plus /></button
            ><button
              :title="
                selection.signature
                  ? t('Eliminar firma de la página')
                  : t('Eliminar imagen')
              "
              @click="removeMark(picked)"
            >
              <Trash2 />
            </button>
          </div>
          <div v-else class="propBlock">
            <h4>{{ t(tools.find((a) => a[0] === tool)?.[1]) }}</h4>
            <p>
              {{
                render &&
                !render.fields.length &&
                !render.lines.length &&
                tool === "edit"
                  ? t(
                      "Usa OCR para extraer texto de esta página o añade texto encima.",
                    )
                  : t(tips[tool])
              }}
            </p>
            <label v-if="tool === 'ink' || tool === 'sign'"
              >{{ t("Color del trazo") }}<input type="color" v-model="ink"
            /></label>
            <button class="border" :disabled="!render" @click="action('text')">
              <Plus />{{ t("Añadir texto") }}
            </button>
          </div>
          <div class="propBlock">
            <h4>{{ t("Documento") }}</h4>
            <div class="detail">
              {{ t("Página") }}
              <span>{{ index + 1 }} {{ t("de") }} {{ pages.length }}</span>
            </div>
            <div class="detail" v-if="render">
              {{ t("Tamaño") }}
              <span
                >{{ Math.round(render.width) }} ×
                {{ Math.round(render.height) }} {{ t("pt") }}</span
              >
            </div>
            <button class="border" @click="exportMenu('range')">
              <FileDown />{{ t("Extraer páginas") }}
            </button>
          </div>
          <div class="propBlock">
            <button
              class="toggle"
              role="switch"
              :aria-checked="autosave"
              @click="switchSave"
            >
              {{ t("Autoguardado") }}<i />
            </button>
            <p>
              {{
                autosave
                  ? t(
                      "Se conserva una copia en este navegador. Desactiva la opción para borrarla.",
                    )
                  : t("Actívalo para recuperar tu trabajo en este navegador.")
              }}
            </p>
          </div>
        </template>
        <small><LockKeyhole />{{ t("Procesamiento local") }}</small>
      </aside>
    </div>
  </article>
  <dialog ref="more" class="tool-sheet" aria-labelledby="sheet-title">
    <div class="heading">
      <h2 id="sheet-title">{{ t("Más herramientas") }}</h2>
      <button :aria-label="t('Cerrar')" @click="more?.close()"><X /></button>
    </div>
    <div class="sheet-grid">
      <button
        @click="
          more?.close();
          pick('scan');
        "
      >
        <Camera />{{ t("Escanear") }}
      </button>
      <button
        @click="
          more?.close();
          finishEdit() && comparison?.open(true);
        "
      >
        <Columns2 />{{ t("Comparar PDF") }}
      </button>
      <button
        v-for="[id, label, icon] in tools.slice(3)"
        :key="id"
        :aria-pressed="tool === id"
        :disabled="!render"
        @click="
          more?.close();
          action(id);
        "
      >
        <component :is="icon" />{{ t(label) }}
      </button>
      <button
        @click="
          more?.close();
          finishEdit() && ocr?.open();
        "
      >
        <ScanText />OCR
      </button>
      <button
        @click="
          more?.close();
          openSearch();
        "
      >
        <Search />{{ t("Reemplazar") }}
      </button>
    </div>
    <p>
      {{
        t(
          "Usa OCR para copiar el texto de una página o crear un PDF completo con texto seleccionable.",
        )
      }}
    </p>
    <button
      v-if="providers.length"
      class="entry border"
      @click="
        more?.close();
        support?.open();
      "
    >
      {{ t("Invítame un café") }}<Coffee />
    </button>
    <div class="actions">
      <LanguageButton />
      <button @click="dark = !dark">
        <Sun v-if="dark" /><Moon v-else />{{
          dark ? t("Modo claro") : t("Modo oscuro")
        }}
      </button>
      <button
        @click="
          more?.close();
          help?.showModal();
        "
      >
        <CircleHelp />{{ t("Ayuda") }}
      </button>
    </div>
  </dialog>
  <dialog ref="closing">
    <h2>{{ t("¿Cerrar el documento?") }}</h2>
    <p>
      {{
        autosave
          ? t("Podrás retomar la copia local en la portada.")
          : t(
              "Descarga el PDF antes de cerrar si quieres conservar los cambios.",
            )
      }}
    </p>
    <div class="actions">
      <button @click="closing?.close()">{{ t("Volver") }}</button><button
        class="delete"
        @click="close"
      >
        {{ t("Cerrar PDF") }}
      </button>
    </div>
  </dialog>
  <dialog ref="help">
    <div class="heading">
      <h2>{{ t("Cómo usar Papira") }}</h2>
      <button :title="t('Cerrar')" @click="help?.close()"><X /></button>
    </div>
    <p>
      <b>{{ t("Editar texto.") }}</b>
      {{
        t(
          "Pulsa una línea y escribe sobre la hoja. Presiona Enter para aplicar o Esc para cancelar. Si el documento es una foto, usa OCR para extraer texto o Texto para escribir encima.",
        )
      }}
    </p>
    <p>
      <b>{{ t("Mover elementos.") }}</b>
      {{
        t(
          "Usa Mayús + clic para seleccionar varios textos modificados o imágenes. Arrastra una esquina marcada para cambiar el tamaño de una imagen. Alt desactiva el ajuste al centro.",
        )
      }}
    </p>
    <p>
      <b>{{ t("Formularios.") }}</b>
      {{
        t(
          "En Editar, pulsa un campo resaltado o Rellenar formulario. Usa Aplicar cambios para guardar los datos de esa página.",
        )
      }}
    </p>
    <p>
      <b>{{ t("Firmas.") }}</b>
      {{
        t(
          "En Firmar, elige Crear o usar firma guardada. Solo se guarda en este navegador si marcas la casilla. Puedes eliminarla desde Mis firmas.",
        )
      }}
    </p>
    <p>
      <b>{{ t("Organizar.") }}</b>
      {{
        t(
          "Arrastra las miniaturas en Páginas para ordenarlas. En móvil, arrastra desde el número de página. También puedes usar Alt + ↑/↓. Usa Ctrl o ⌘ + Z para deshacer y Ctrl o ⌘ + S para descargar.",
        )
      }}
    </p>
    <p>
      <b>{{ t("Privacidad.") }}</b>
      {{
        t(
          "Los archivos se procesan en el navegador. El guardado local es opcional. Cubrir no borra datos sensibles. Firmar crea un dibujo sin certificado.",
        )
      }}
    </p>
  </dialog>
  <ScanDialog ref="scanner" @scanned="open" />
  <CompareDialog ref="comparison" />
  <SignatureDialog ref="signatureDialog" @insert="placeImage($event, true)" />
  <FormDialog ref="formDialog" />
  <ExportDialog
    ref="exporting"
    @searchable="ocr?.open(true)"
    @download-started="support?.invite()"
  />
  <OcrDialog ref="ocr" />
  <dialog ref="search" @cancel="replacing && $event.preventDefault()">
    <div class="heading">
      <h2>{{ t("Buscar y reemplazar") }}</h2>
      <button
        :title="t('Cerrar')"
        :disabled="replacing"
        @click="search?.close()"
      >
        <X />
      </button>
    </div>
    <label
      >{{ t("Buscar")
      }}<input
        v-model="query"
        :disabled="replacing"
        :placeholder="t('Texto exacto')" /></label
    ><label
      >{{ t("Reemplazar por")
      }}<input
        v-model="replacement"
        :disabled="replacing"
        :placeholder="t('Nuevo texto')"
    /></label>
    <p>
      {{
        t(finding) ||
        t(
          "Se revisan todas las páginas y se distinguen mayúsculas. Si dejas el segundo campo vacío, se borrará la coincidencia.",
        )
      }}
    </p>
    <button class="primary" @click="replace" :disabled="replacing">
      {{ replacing ? t("Reemplazando…") : t("Reemplazar todo") }}
    </button>
  </dialog>
  <dialog ref="log">
    <div class="heading">
      <h2>{{ t("Historial") }}</h2>
      <button :title="t('Cerrar')" @click="log?.close()"><X /></button>
    </div>
    <p>{{ t("Pulsa un cambio para volver al momento anterior.") }}</p>
    <p v-if="!history.length">{{ t("Sin cambios en esta sesión.") }}</p>
    <button
      v-for="(entry, i) in history"
      :key="i"
      class="entry"
      @click="
        jump(i);
        log?.close();
      "
    >
      {{ i + 1 }}. {{ t(entry[2])
      }}<small>{{ t("Pág.") }} {{ entry[1] + 1 }}</small>
    </button>
  </dialog>
</template>
