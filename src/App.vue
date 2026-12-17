<script setup>
import { readDraft, writeDraft, deleteDraft } from "./draft";
import { dragGroup, resizeImage } from "./geometry";
import { artwork } from "./art";
import Welcome from "./Welcome.vue";
import Thumbnail from "./Thumbnail.vue";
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
  CircleHelp,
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
} from "@lucide/vue";
import { source, demo, preview, exportPdf, measure, replaceText } from "./pdf";
const sources = [],
  history = shallowRef([]),
  future = shallowRef([]);
const pages = shallowRef([]),
  index = ref(0),
  page = computed(() => pages.value[index.value]);
const title = ref(""),
  err = ref(""),
  busy = ref(""),
  selected = ref([]),
  tool = ref("edit"),
  zoom = ref(100),
  side = ref(window.innerWidth > 850),
  compact = ref(true);
const pdfInput = ref(),
  imageInput = ref(),
  surface = ref(),
  panel = ref(true),
  field = ref(),
  workspace = ref();
const render = shallowRef(null),
  edit = ref(null),
  stroke = shallowRef(null),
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
];
const tips = {
  cover:
    "Arrastra para cubrir con blanco. El contenido original sigue siendo recuperable.",
  edit: "Pulsa una línea para cambiarla o arrastra un elemento añadido para moverlo.",
  text: "Pulsa en la hoja para colocar otro texto.",
  image: "Arrastra la imagen para moverla.",
  highlight: "Arrastra para resaltar una zona.",
  ink: "Dibuja sobre la página.",
  sign: "Firma a mano sobre la página.",
};
const families = [
  "Helvetica",
  "Helvetica-Bold",
  "Helvetica-Oblique",
  "Helvetica-BoldOblique",
  "Times-Roman",
  "Times-Bold",
  "Times-Italic",
  "Times-BoldItalic",
  "Courier",
  "Courier-Bold",
  "Courier-Oblique",
  "Courier-BoldOblique",
];
const visibleLines = computed(
  () =>
    render.value?.lines.filter(
      (l) => !page.value.marks.some((m) => m.original?.id === l.id),
    ) || [],
);
const selection = computed(() => page.value?.marks[picked.value]);
const odd = computed(() => page.value?.rotation % 180 !== 0);
const ratio = computed(() =>
  render.value ? render.value.width / render.value.height : 1,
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
function fail(e) {
  err.value = e instanceof Error ? e.message : String(e);
}
function url(png) {
  return URL.createObjectURL(new Blob([png], { type: "image/png" }));
}
function refresh() {
  const p = page.value;
  if (!p) return;
  try {
    const info = preview(sources[p.source], p);
    const src = url(info.png);
    if (render.value) URL.revokeObjectURL(render.value.src);
    render.value = { ...info, src };
  } catch (e) {
    fail(e);
    render.value = null;
  }
}
watch(page, (p, prev) => {
  if (p?.key !== prev?.key) {
    picked.value = -1;
    selected.value = [];
    if (workspace.value) workspace.value.scrollTop = 0;
  }
  refresh();
});
function commit(list, i = index.value, label = "Editar página") {
  history.value = [
    ...history.value.slice(-59),
    [pages.value, index.value, label],
  ];
  future.value = [];
  pages.value = list;
  index.value = i;
}
function undo(redo = false) {
  if (edit.value) return;
  const from = redo ? future : history,
    to = redo ? history : future;
  if (!from.value.length) return;
  const [list, i, label] = from.value.at(-1);
  to.value = [...to.value, [pages.value, index.value, label]];
  from.value = from.value.slice(0, -1);
  pages.value = list;
  index.value = i;
  picked.value = -1;
  selected.value = [];
}
function marks(next, label = "Editar elemento") {
  const changed = { ...page.value, marks: next };
  // Validate a new layer before keeping it in history.
  preview(sources[changed.source], changed, 60, false);
  commit(
    pages.value.map((p) => (p === page.value ? changed : p)),
    index.value,
    label,
  );
}
function removeMark(i) {
  const list = page.value.marks.slice();
  if (list[i].original) list[i] = { ...list[i], text: "" };
  else list.splice(i, 1);
  marks(list);
  picked.value = -1;
  selected.value = [];
}
function action(name) {
  if (!finishEdit()) return;
  if (narrow.matches) side.value = false;
  picked.value = -1;
  selected.value = [];
  err.value = "";
  if (name === "image") {
    imageInput.value.click();
    return;
  }
  tool.value = name;
  if (name === "text") newText(...center());
}
function center() {
  const outer = workspace.value.getBoundingClientRect(),
    inner = surface.value.getBoundingClientRect();
  return point({
    clientX:
      (Math.max(inner.left, outer.left) + Math.min(inner.right, outer.right)) /
      2,
    clientY:
      (Math.max(inner.top, outer.top) + Math.min(inner.bottom, outer.bottom)) /
      2,
  });
}
async function open(files) {
  if (!files.length || busy.value) return;
  busy.value = "Abriendo PDF…";
  err.value = "";
  try {
    const add = [],
      docs = [];
    for (const f of files) {
      const src = source(
        f === "demo"
          ? demo(await artwork())
          : new Uint8Array(await f.arrayBuffer()),
      );
      const n = sources.length + docs.length;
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
    preview(docs[0], add[0], 100, false);
    sources.push(...docs);
    if (narrow.matches) side.value = false;
    if (!pages.value.length) {
      title.value = files[0].name || "Patagonia.pdf";
      pages.value = add;
    } else
      commit([...pages.value, ...add], pages.value.length, "Unir archivos");
    const id = pending.value;
    pending.value = "edit";
    await nextTick();
    if (id === "split") exportMenu("range");
    if (id === "replace") openSearch();
    if (id === "sign") action("sign");
    if (id === "merge" && files.length === 1)
      toast("Usa «Unir PDF» para añadir el siguiente documento.");
  } catch (e) {
    fail("No se pudo abrir el PDF. " + e.message);
  } finally {
    busy.value = "";
    pdfInput.value.value = "";
  }
}
const closing = ref();
function close() {
  closing.value?.close();
  if (render.value) URL.revokeObjectURL(render.value.src);
  render.value = null;
  pages.value = [];
  sources.length = 0;
  history.value = [];
  future.value = [];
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
function download() {
  let list = pages.value;
  if (mode.value === "range") {
    const out = new Set();
    for (const part of range.value.split(",")) {
      const match = part.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);
      const start = Number(match?.[1]),
        end = Number(match?.[2] ?? start);
      if (!match || start < 1 || end < start || end > pages.value.length) {
        rangeError.value = "Escribe páginas válidas, por ejemplo 1, 3-5.";
        return;
      }
      for (let n = start; n <= end; n++) out.add(pages.value[n - 1]);
    }
    list = [...out];
  }
  exporting.value.close();
  busy.value = "Guardando PDF…";
  setTimeout(() => {
    try {
      const png = mode.value === "png";
      const bytes = png
        ? preview(
            source(exportPdf(sources, [page.value], true)),
            { index: 0, marks: [] },
            2400,
            false,
          ).png
        : exportPdf(sources, list, compact.value);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(
        new Blob([bytes], { type: png ? "image/png" : "application/pdf" }),
      );
      a.download =
        title.value.replace(/\.pdf$/i, "") +
        (png
          ? "-pagina-" + (index.value + 1) + ".png"
          : mode.value === "range"
            ? "-seleccion.pdf"
            : "-editado.pdf");
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    } catch (e) {
      fail(e);
    } finally {
      busy.value = "";
    }
  }, 40);
}
function movePage(delta) {
  const list = pages.value.slice();
  list.splice(index.value + delta, 0, ...list.splice(index.value, 1));
  commit(list, index.value + delta, "Reordenar páginas");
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
function newText(x, y) {
  // Keep a second insertion from obscuring the previous one.
  const limit = render.value.height - 24;
  for (let n = 0; n < 12 && y < limit; n++) {
    const occupied = page.value.marks.find(
      (a) =>
        a.type === "text" &&
        a.text &&
        x >= a.x - 5 &&
        x < a.x + a.w &&
        Math.abs(y + 12 - a.y) < a.h,
    );
    if (!occupied) break;
    y += occupied.h + 4;
  }
  show({
    type: "text",
    x: Math.max(4, x - 5),
    y: Math.min(render.value.height - 5, y + 12),
    text: "",
    size: 16,
    face: "Helvetica",
    color: "#152d37",
  });
}
async function show(mark, i = -1) {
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
  field.value.focus();
  field.value.select();
  if (narrow.matches) field.value.scrollIntoView({ block: "center" });
}
function setText(erase = false) {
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
      const limit = t.original ? render.value.width - t.x : render.value.width;
      if (w > limit || h > render.value.height)
        throw Error(
          "El texto no cabe en la hoja. Reduce su tamaño o acórtalo.",
        );
      t.w = Math.max(2, w);
      t.h = h;
      if (!t.original) {
        t.x = Math.max(0, Math.min(t.x, render.value.width - w));
        t.y = Math.max(
          t.size * 0.94,
          Math.min(t.y, render.value.height - h + t.size * 0.94),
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
    edit.value.error = e.message;
    return false;
  }
}
function point(e) {
  const r = surface.value.getBoundingClientRect(),
    x = (e.clientX - r.left) / r.width,
    y = (e.clientY - r.top) / r.height;
  const [a, b] = [
    [x, y],
    [y, 1 - x],
    [1 - x, 1 - y],
    [1 - y, x],
  ][page.value.rotation / 90];
  return [
    Math.max(0, Math.min(1, a)) * render.value.width,
    Math.max(0, Math.min(1, b)) * render.value.height,
  ];
}
function box(m) {
  const [x, y, r, b] = m.box || [m.x, m.y, m.x + m.w, m.y + m.h];
  const left = m.type ? m.x : x,
    top = m.type === "text" ? m.y - 0.94 * m.size : m.type ? m.y : y;
  return {
    left: (left / render.value.width) * 100 + "%",
    top: (top / render.value.height) * 100 + "%",
    width: ((m.type ? m.w : r - x) / render.value.width) * 100 + "%",
    height: ((m.type ? m.h : b - y) / render.value.height) * 100 + "%",
  };
}
async function addImage(e) {
  const file = e.target.files[0];
  if (!file) return;
  e.target.value = "";
  try {
    const bitmap = await createImageBitmap(file);
    const s = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * s));
    canvas.height = Math.max(1, Math.round(bitmap.height * s));
    canvas
      .getContext("2d")
      .drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise((resolve) => canvas.toBlob(resolve));
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const factor = Math.min(
      (render.value.width * 0.32) / canvas.width,
      (render.value.height * 0.32) / canvas.height,
    );
    const w = canvas.width * factor,
      h = canvas.height * factor,
      [x, y] = center();
    const m = constrain({
      type: "image",
      bytes,
      w,
      h,
      x: x - w / 2,
      y: y - h / 2,
    });
    marks([...page.value.marks, m], "Insertar imagen");
    tool.value = "edit";
    picked.value = page.value.marks.length - 1;
    selected.value = [picked.value];
  } catch (e) {
    fail("No se pudo insertar la imagen. " + e.message);
  }
}
function constrain(m) {
  const offset = m.type === "text" ? 0.94 * m.size : 0;
  return {
    ...m,
    x: Math.max(0, Math.min(m.x, render.value.width - m.w)),
    y: Math.max(offset, Math.min(m.y, render.value.height - m.h + offset)),
  };
}
function changeImage(factor) {
  const m = selection.value;
  if (
    m.w * factor > render.value.width ||
    m.h * factor > render.value.height ||
    m.w * factor < 5
  )
    return;
  marks(
    page.value.marks.map((a) =>
      a === m ? constrain({ ...m, w: m.w * factor, h: m.h * factor }) : a,
    ),
  );
}
function begin(e, i = -1, resize = false) {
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
  surface.value.setPointerCapture(e.pointerId);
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
function draw(e) {
  const d = stroke.value;
  if (!d || !e.isPrimary) return;
  const [x, y] = point(e);
  if (d.kind === "resize") {
    const next = page.value.marks.slice();
    next[d.i] = resizeImage(next[d.i], x, y, render.value);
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
          render.value,
          !e.altKey,
        ),
      };
  } else if (["highlight", "cover"].includes(d.kind)) {
    stroke.value = {
      ...d,
      rect: {
        type: d.kind,
        x: Math.min(d.x, x),
        y: Math.min(d.y, y),
        w: Math.abs(d.x - x),
        h: Math.abs(d.y - y),
      },
    };
  } else if (d.kind !== "text")
    stroke.value = { ...d, points: [...d.points, [x, y]] };
}
function finish(e) {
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
    !selected.value.includes(i) ? [m] : m.original ? [{ ...m, text: "" }] : [],
  );
  marks(next, "Eliminar selección");
  selected.value = [];
  picked.value = -1;
}
function key(e) {
  if (
    !pages.value.length ||
    closing.value?.open ||
    document.querySelector("dialog[open]") ||
    busy.value ||
    e.target.matches("input,textarea,select")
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
const narrow = window.matchMedia("(max-width:850px)");
function syncSide() {
  side.value = !narrow.matches;
  panel.value = !narrow.matches || !!edit.value;
}
narrow.addEventListener("change", syncSide);
onUnmounted(() => narrow.removeEventListener("change", syncSide));
window.addEventListener("keydown", key);
onUnmounted(() => window.removeEventListener("keydown", key));

const pending = ref("edit"),
  mode = ref("all"),
  range = ref(""),
  rangeError = ref(""),
  exporting = ref(),
  help = ref(),
  search = ref(),
  query = ref(""),
  replacement = ref(""),
  finding = ref(""),
  log = ref(),
  notification = ref(""),
  dark = ref(false);
const autosave = ref(false),
  draft = shallowRef(null);
panel.value = !narrow.matches;
let timer;
function toast(text) {
  notification.value = text;
  clearTimeout(timer);
  timer = setTimeout(() => (notification.value = ""), 3400);
}
function pick(id) {
  if (!finishEdit()) return;
  pending.value = id;
  pdfInput.value.click();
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
function navigate(i) {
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
  if (history.value.length) closing.value.showModal();
  else close();
}
function exportMenu(value = "all") {
  if (!finishEdit()) return;
  mode.value = value;
  range.value = String(index.value + 1);
  rangeError.value = "";
  exporting.value.showModal();
}
function openSearch() {
  if (!finishEdit()) return;
  finding.value = "";
  search.value.showModal();
}
function replace() {
  try {
    const { list, count } = replaceText(
      sources,
      pages.value,
      query.value,
      replacement.value,
    );
    if (!count) {
      finding.value = "No hay coincidencias exactas.";
      return;
    }
    commit(list, index.value, "Reemplazar texto");
    search.value.close();
    toast("Reemplazos realizados: " + count);
  } catch (e) {
    finding.value = e.message;
  }
}
function jump(i) {
  while (history.value.length > i) undo();
}
function onFieldKey(e) {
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
    w = render.value.width,
    h = render.value.height;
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
    sources: sources.slice(),
    index: index.value,
  };
  try {
    await writeDraft(value);
    draft.value = value;
  } catch {
    autosave.value = false;
    fail("No se pudo guardar en este navegador. Descarga una copia.");
  }
}
function switchSave() {
  if (
    !autosave.value &&
    draft.value &&
    !confirm("¿Reemplazar el borrador local anterior?")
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
    draft.value = null;
  } catch {
    fail("No se pudo eliminar el borrador.");
  } finally {
    busy.value = "";
  }
}
function resume() {
  const saved = draft.value;
  sources.push(...saved.sources);
  pages.value = saved.pages;
  index.value = saved.index;
  title.value = saved.title;
  autosave.value = true;
}
watch(pages, storeSession);
readDraft()
  .then((d) => (draft.value = d))
  .catch(() => {});
watch(dark, (d) => document.documentElement.classList.toggle("dark", d));
</script>
<template>
  <input
    ref="pdfInput"
    type="file"
    accept="application/pdf,.pdf"
    multiple
    hidden
    @change="open([...$event.target.files])"
  />
  <input
    ref="imageInput"
    type="file"
    accept="image/jpeg,image/png,image/webp"
    hidden
    @change="addImage"
  />
  <header :class="{ editor: page }">
    <button class="logo" title="Inicio" @click="page && askClose()">
      <svg viewBox="0 0 44 44" aria-hidden="true">
        <path d="M3 9 38 2 26 39 15 24 7 28Z" fill="#ff694c" />
        <path d="M3 9 38 2 15 24Z" fill="#ff937b" />
        <path d="M15 24 38 2 18 30 12 39Z" fill="#a83023" />
        <path d="m15 24 11 15 6-20 6-17Z" fill="#f85231" /></svg
      >Papira
    </button>
    <template v-if="page">
      <strong :title="title">{{ title }}</strong>
      <div class="group">
        <button
          title="Deshacer"
          :disabled="!history.length || !!edit"
          @click="undo()"
        >
          <Undo2 />
        </button>
        <button
          title="Rehacer"
          :disabled="!future.length || !!edit"
          @click="undo(true)"
        >
          <Redo2 />
        </button>
        <button title="Historial" @click="finishEdit() && log.showModal()">
          <History />
        </button>
      </div>
      <button class="primary" @click="exportMenu()">
        <Download />Descargar
      </button>
      <button title="Cerrar PDF" @click="askClose"><X /></button>
    </template>
    <template v-else>
      <button class="navlink" @click="demoClick">Ver ejemplo</button>
      <a class="navlink" href="#tools">Herramientas</a>
    </template>
    <button
      class="theme"
      :title="dark ? 'Modo claro' : 'Modo oscuro'"
      @click="dark = !dark"
    >
      <Sun v-if="dark" /><Moon v-else />
    </button>
    <button class="help" title="Ayuda" @click="help.showModal()">
      <CircleHelp /><span v-if="!page">Ayuda</span>
    </button>
  </header>
  <div class="notice" v-if="notification" role="status">{{ notification }}</div>
  <div v-if="err" role="alert">
    {{ err }}<button @click="err = ''"><X /></button>
  </div>
  <div v-if="busy" class="busy">{{ busy }}</div>
  <Welcome
    v-if="!page"
    :draft="draft?.title"
    @discard="discard"
    @resume="resume"
    @demo="demoClick"
    @drop="
      pending = 'edit';
      open($event);
    "
    @open="pick"
  />
  <article v-else>
    <nav>
      <button
        title="Páginas"
        @click="
          side = !side;
          if (narrow.matches) panel = false;
        "
      >
        <PanelLeft />
      </button>
      <div class="tools">
        <button
          v-for="[id, label, icon] in tools"
          :key="id"
          :disabled="!render"
          :aria-pressed="tool === id"
          @click="action(id)"
        >
          <component :is="icon" />{{ label }}
        </button>
        <button @click="openSearch"><Search />Reemplazar</button>
      </div>
      <button
        title="Propiedades"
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
            Páginas <small>{{ pages.length }}</small>
          </h3>
          <button title="Ocultar páginas" @click="side = false"><X /></button>
        </div>
        <div class="list">
          <button
            v-for="(p, i) in pages"
            class="row"
            :key="p.key"
            :aria-pressed="index === i"
            @click="navigate(i)"
          >
            <Thumbnail :item="p" :source="sources[p.source]" /><span>{{
              i + 1
            }}</span>
          </button>
        </div>
        <div class="group">
          <button
            title="Subir página"
            :disabled="!index || !!edit"
            @click="movePage(-1)"
          >
            <ArrowUp /></button
          ><button
            title="Bajar página"
            :disabled="index === pages.length - 1 || !!edit"
            @click="movePage(1)"
          >
            <ArrowDown />
          </button>
          <button title="Girar página" :disabled="!!edit" @click="rotate">
            <RotateCw />
          </button>
          <button
            title="Eliminar página"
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
          <FilePlus2 />Unir PDF
        </button>
      </aside>
      <div class="stage">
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
                  alt="Vista de la página"
                />
                <template v-if="tool === 'edit'">
                  <button
                    v-for="l in visibleLines"
                    :key="'l' + l.id"
                    :title="l.text"
                    class="hit"
                    :style="box(l)"
                    @pointerdown.stop
                    @click="show({ ...l, type: 'text', original: l })"
                  ></button>
                  <template v-for="(m, i) in page.marks" :key="'a' + i">
                    <button
                      v-if="m.type === 'image' || (m.type === 'text' && m.text)"
                      class="hit added"
                      :class="{ selected: selected.includes(i) }"
                      :title="m.text || 'Imagen'"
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
                      title="Ajustar tamaño"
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
                  placeholder="Escribe aquí"
                  spellcheck="false"
                  aria-label="Texto"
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
            title="Página anterior"
            :disabled="!index"
            @click="navigate(index - 1)"
          >
            <ChevronLeft />
          </button>
          {{ index + 1 }} de {{ pages.length
          }}<button
            title="Página siguiente"
            :disabled="index === pages.length - 1"
            @click="navigate(index + 1)"
          >
            <ChevronRight />
          </button>
          <span class="divider" /><button
            title="Alejar"
            :disabled="zoom <= 50"
            @click="zoom -= 25"
          >
            <Minus /></button
          ><button title="Restablecer" @click="zoom = 100">{{ zoom }}%</button
          ><button title="Acercar" :disabled="zoom >= 250" @click="zoom += 25">
            <Plus />
          </button>
        </div>
      </div>
      <aside v-if="panel" class="props">
        <div class="heading">
          <h3>{{ edit ? "Propiedades de texto" : "Propiedades" }}</h3>
          <button title="Ocultar propiedades" @click="panel = false">
            <X />
          </button>
        </div>
        <div v-if="edit" class="editing">
          <label
            >Fuente<select v-model="edit.mark.face">
              <option v-for="f in families" :key="f">{{ f }}</option>
            </select></label
          >
          <div class="format">
            <label
              >Tamaño (pt)<input
                type="number"
                min="1"
                max="500"
                step=".5"
                v-model.number="edit.mark.size" /></label
            ><label
              >Color<input type="color" v-model="edit.mark.color"
            /></label>
          </div>
          <p class="error" v-if="edit.error">{{ edit.error }}</p>
          <p v-else>
            {{
              edit.mark.original
                ? "Edita la línea directamente en el PDF. La fuente es una aproximación."
                : "Usa Mayús + Enter para añadir otra línea."
            }}
          </p>
          <div class="actions">
            <button class="border" @click="edit = null">Cancelar</button
            ><button class="primary" @click="setText()">
              <Check />Aplicar
            </button>
          </div>
          <button
            v-if="edit.mark.original || edit.i >= 0"
            class="delete"
            @click="setText(true)"
          >
            <Trash2 />Eliminar texto
          </button>
        </div>
        <template v-else>
          <div class="propBlock" v-if="selected.length > 1">
            <h4>{{ selected.length }} elementos</h4>
            <p>Arrastra la selección para moverla. Pulsa Esc para soltarla.</p>
            <button class="delete" @click="removeSelected">
              <Trash2 />Eliminar selección
            </button>
          </div>
          <div class="propBlock" v-else-if="selection?.type === 'image'">
            <h4>Imagen</h4>
            <p>Arrastra la imagen para moverla.</p>
            <button title="Reducir" @click="changeImage(0.8)"><Minus /></button
            ><button title="Ampliar" @click="changeImage(1.2)"><Plus /></button
            ><button title="Eliminar imagen" @click="removeMark(picked)">
              <Trash2 />
            </button>
          </div>
          <div v-else class="propBlock">
            <h4>{{ tools.find((a) => a[0] === tool)?.[1] }}</h4>
            <p>
              {{
                render && !render.lines.length && tool === "edit"
                  ? "No se detectó texto horizontal editable. Puedes añadir texto o imágenes."
                  : tips[tool]
              }}
            </p>
            <label v-if="tool === 'ink' || tool === 'sign'"
              >Color del trazo<input type="color" v-model="ink"
            /></label>
            <button class="border" @click="action('text')">
              <Plus />Añadir texto
            </button>
          </div>
          <div class="propBlock">
            <h4>Documento</h4>
            <div class="detail">
              Página <span>{{ index + 1 }} de {{ pages.length }}</span>
            </div>
            <div class="detail" v-if="render">
              Tamaño
              <span
                >{{ Math.round(render.width) }} ×
                {{ Math.round(render.height) }} pt</span
              >
            </div>
            <button class="border" @click="exportMenu('range')">
              <FileDown />Extraer páginas
            </button>
          </div>
          <div class="propBlock">
            <button
              class="toggle"
              role="switch"
              :aria-checked="autosave"
              @click="switchSave"
            >
              Autoguardado<i />
            </button>
            <p>
              {{
                autosave
                  ? "Se conserva una copia en este navegador. Desactiva la opción para borrarla."
                  : "Actívalo para recuperar tu trabajo en este navegador."
              }}
            </p>
          </div>
        </template>
        <small><LockKeyhole />Procesamiento local</small>
      </aside>
    </div>
  </article>
  <dialog ref="closing">
    <h2>¿Cerrar el documento?</h2>
    <p>
      {{
        autosave
          ? "Podrás retomar la copia local en la portada."
          : "Descarga el PDF antes de cerrar si quieres conservar los cambios."
      }}
    </p>
    <div class="actions">
      <button @click="closing.close()">Volver</button
      ><button class="delete" @click="close">Cerrar PDF</button>
    </div>
  </dialog>
  <dialog ref="help">
    <div class="heading">
      <h2>Cómo usar Papira</h2>
      <button title="Cerrar" @click="help.close()"><X /></button>
    </div>
    <p>
      <b>Editar texto.</b> Pulsa una línea y escribe sobre la hoja. Presiona
      Enter para aplicar o Esc para cancelar. Si el documento es una foto, usa
      Texto para escribir encima.
    </p>
    <p>
      <b>Mover elementos.</b> Usa Mayús + clic para seleccionar varios textos
      modificados o imágenes. Arrastra una esquina marcada para cambiar el
      tamaño de una imagen. Alt desactiva el ajuste al centro.
    </p>
    <p>
      <b>Organizar.</b> Abre el panel de páginas para añadir, mover o eliminar
      hojas. Usa Ctrl o ⌘ + Z para deshacer y Ctrl o ⌘ + S para descargar.
    </p>
    <p>
      <b>Privacidad.</b> Los archivos se procesan en el navegador. El guardado
      local es opcional. Cubrir no borra datos sensibles. Firmar crea un dibujo
      sin certificado.
    </p>
  </dialog>
  <dialog ref="exporting">
    <div class="heading">
      <h2>Descargar</h2>
      <button title="Cerrar" @click="exporting.close()"><X /></button>
    </div>
    <label
      >Contenido<select v-model="mode">
        <option value="all">Todo el PDF</option>
        <option value="range">Páginas seleccionadas (PDF)</option>
        <option value="png">Página actual (PNG)</option>
      </select></label
    >
    <label v-if="mode === 'range'"
      >Páginas<input v-model="range" placeholder="1, 3-5"
    /></label>
    <label class="checkbox" v-if="mode !== 'png'"
      ><input type="checkbox" v-model="compact" />Optimizar tamaño del
      PDF</label
    >
    <p class="error" v-if="rangeError">{{ rangeError }}</p>
    <button class="primary" @click="download"><Download />Guardar copia</button>
  </dialog>
  <dialog ref="search">
    <div class="heading">
      <h2>Buscar y reemplazar</h2>
      <button title="Cerrar" @click="search.close()"><X /></button>
    </div>
    <label>Buscar<input v-model="query" placeholder="Texto exacto" /></label
    ><label
      >Reemplazar por<input v-model="replacement" placeholder="Nuevo texto"
    /></label>
    <p>
      {{
        finding ||
        "Se revisan todas las páginas y se distinguen mayúsculas. Si dejas el segundo campo vacío, se borrará la coincidencia."
      }}
    </p>
    <button class="primary" @click="replace">Reemplazar todo</button>
  </dialog>
  <dialog ref="log">
    <div class="heading">
      <h2>Historial</h2>
      <button title="Cerrar" @click="log.close()"><X /></button>
    </div>
    <p>Pulsa un cambio para volver al momento anterior.</p>
    <p v-if="!history.length">Sin cambios en esta sesión.</p>
    <button
      v-for="(entry, i) in history"
      :key="i"
      class="entry"
      @click="
        jump(i);
        log.close();
      "
    >
      {{ i + 1 }}. {{ entry[2] }}<small>Pág. {{ entry[1] + 1 }}</small>
    </button>
  </dialog>
</template>
