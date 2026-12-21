import mu, { type PDFDocument, type PDFPage } from "mupdf";
import { exportPdf, addOcrLayer } from "./pdf.ts";
import { latin, type Page, type Source, type TextMark } from "./model.ts";

type Box = { x: number; y: number; w: number; h: number };
type Block =
  | { type: "text"; lines: { text: string; bbox: Box }[] }
  | { type: "image"; bbox: Box };
type Frame = { width: number; height: number; native: Box[] };
const supported = new Set(latin.slice(32));

// Tesseract TSV level 5 contains word boxes in raster coordinates. Fit each
// word independently so a search result lines up with the scanned ink.
function words(page: PDFPage, frame: Frame, tsv: string) {
  const [left, top, right, bottom] = page.getBounds();
  const sx = (right - left) / frame.width,
    sy = (bottom - top) / frame.height;
  const marks: TextMark[] = [];
  for (const row of tsv.split("\n")) {
    const fields = row.split("\t");
    if (fields[0] !== "5" || fields.length < 12) continue;
    const text = Array.from(fields[11].trim().normalize("NFKC"))
      .filter((c) => supported.has(c))
      .join("");
    const [px, py, pw, ph] = fields.slice(6, 10).map(Number);
    if (
      !text ||
      !(
        px >= 0 &&
        py >= 0 &&
        pw > 0 &&
        ph > 0 &&
        px + pw <= frame.width &&
        py + ph <= frame.height
      )
    )
      continue;
    const x = left + px * sx,
      y = top + py * sy,
      w = pw * sx,
      h = ph * sy;
    const cx = x + w / 2,
      cy = y + h / 2;
    if (
      frame.native.some(
        (b) =>
          cx >= b.x - 1 &&
          cx <= b.x + b.w + 1 &&
          cy >= b.y - 1 &&
          cy <= b.y + b.h + 1,
      )
    )
      continue;
    marks.push({
      type: "text",
      text,
      face: "Helvetica",
      color: "#000000",
      size: h,
      x,
      y: y + h * 0.88,
      w,
      h,
    });
  }
  return marks;
}

// Own just the edited PDF and the current page's geometry in the PDF worker.
// A job ID prevents a late cancellation from closing a newer job.
export function createSearchable() {
  let current:
    | { id: number; pdf: PDFDocument; frame?: Frame & { index: number } }
    | undefined;
  function get(id: number) {
    if (!current || current.id !== id) throw Error("OCR cancelado.");
    return current;
  }
  function close(id: number) {
    if (current?.id !== id) return;
    current.pdf.destroy();
    current = undefined;
  }
  function begin(id: number, sources: Source[], pages: Page[]) {
    if (current) close(current.id);
    current = { id, pdf: new mu.PDFDocument(exportPdf(sources, pages, false)) };
  }
  function render(id: number, index: number) {
    const state = get(id),
      page = state.pdf.loadPage(index);
    state.frame = undefined;
    try {
      const text = page.toStructuredText("preserve-images");
      let blocks: Block[];
      try {
        blocks = JSON.parse(text.asJSON()).blocks;
      } finally {
        text.destroy();
      }
      const native = blocks.flatMap((b) =>
        b.type === "text"
          ? b.lines.filter((l) => l.text.trim()).map((l) => l.bbox)
          : [],
      );
      if (native.length && !blocks.some((b) => b.type === "image")) return null;
      const [x, y, r, b] = page.getBounds();
      const scale = Math.min(3, 2400 / Math.max(r - x, b - y));
      const pix = page.toPixmap(
        mu.Matrix.scale(scale, scale),
        mu.ColorSpace.DeviceGray,
        false,
        true,
      );
      try {
        state.frame = {
          index,
          native,
          width: pix.getWidth(),
          height: pix.getHeight(),
        };
        return pix.asPNG().slice();
      } finally {
        pix.destroy();
      }
    } finally {
      page.destroy();
    }
  }
  function apply(id: number, index: number, tsv: string) {
    const state = get(id),
      frame = state.frame;
    if (frame?.index !== index) throw Error("OCR cancelado.");
    state.frame = undefined;
    const page = state.pdf.loadPage(index);
    try {
      const marks = words(page, frame, tsv);
      if (marks.length) addOcrLayer(state.pdf, page, marks);
      return marks.length ? "added" : frame.native.length ? "native" : "empty";
    } finally {
      page.destroy();
    }
  }
  function finish(id: number) {
    const { pdf } = get(id);
    try {
      const buffer = pdf.saveToBuffer("garbage=2,compress");
      try {
        return buffer.asUint8Array().slice();
      } finally {
        buffer.destroy();
      }
    } finally {
      close(id);
    }
  }
  return { begin, render, apply, finish, close };
}
