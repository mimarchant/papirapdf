import mu, { type PDFDocument, type PDFPage, type Pixmap } from "mupdf";
import { exportPdf } from "./pdf.ts";
import type { Page, Source } from "./model.ts";
export type Change = "same" | "changed" | "added" | "removed";
export type InputPDF =
  Uint8Array<ArrayBuffer> | { sources: Source[]; pages: Page[] };
export type VisualPage = {
  width: number;
  height: number;
  png: Uint8Array<ArrayBuffer>;
};
export type Diff = {
  status: Change;
  left?: VisualPage;
  right?: VisualPage;
  path: string;
};

function open(input: InputPDF) {
  const bytes =
    input instanceof Uint8Array
      ? input
      : exportPdf(input.sources, input.pages, false);
  const doc = new mu.PDFDocument(bytes);
  try {
    if (doc.needsPassword()) throw Error("Elige un PDF sin contraseña.");
    if (!doc.countPages()) throw Error("El documento no tiene páginas.");
    return doc;
  } catch (e) {
    doc.destroy();
    throw e;
  }
}
function dimensions(p: PDFPage) {
  const [x, y, r, b] = p.getBounds();
  if (!(r > x && b > y)) throw Error("Dimensiones inválidas.");
  return [r - x, b - y];
}
// Compare RGB samples at a common physical scale. Store changed tiles, not a
// second full image buffer. Merge adjacent tiles into horizontal SVG runs.
function differences(a: Pixmap, b: Pixmap, detail: boolean) {
  const x = a.getPixels(),
    y = b.getPixels();
  const sw = a.getStride(),
    tw = b.getStride();
  const width = Math.max(a.getWidth(), b.getWidth()),
    height = Math.max(a.getHeight(), b.getHeight());
  const w = Math.min(a.getWidth(), b.getWidth()),
    h = Math.min(a.getHeight(), b.getHeight());
  let path = "";
  const step = 16;
  for (let row = 0; row < height; row += step) {
    let start = -1;
    const end = Math.min(row + step, height);
    for (let col = 0; col < width; col += step) {
      const right = Math.min(col + step, width);
      let diff = right > w || end > h;
      for (let j = row; j < end && !diff; j++) {
        let ax = j * sw + col * 3,
          bx = j * tw + col * 3;
        for (let i = 0; i < (right - col) * 3; i++) {
          if (Math.abs(x[ax++] - y[bx++]) > 18) {
            diff = true;
            break;
          }
        }
      }
      if (diff && !detail) return "changed";
      if (diff && start === -1) start = col;
      if (start >= 0 && (!diff || right === width)) {
        const len = (diff ? right : col) - start;
        path +=
          "M" +
          start +
          " " +
          row +
          "h" +
          len +
          "v" +
          (end - row) +
          "h-" +
          len +
          "Z";
        start = -1;
      }
    }
  }
  return path;
}

export function createComparison() {
  let pair: [PDFDocument, PDFDocument] | undefined;
  function close() {
    if (pair) for (const doc of pair) doc.destroy();
    pair = undefined;
  }
  function begin(a: InputPDF, b: Uint8Array<ArrayBuffer>) {
    close();
    const left = open(a);
    try {
      pair = [left, open(b)];
    } catch (e) {
      left.destroy();
      throw e;
    }
    return pair.map((doc) => doc.countPages());
  }
  function inspect(index: number, detail: boolean): Diff {
    if (!pair) throw Error("Comparación cerrada");
    const pages: PDFPage[] = [],
      pix: Pixmap[] = [];
    try {
      const exists = pair.map((doc) => index >= 0 && index < doc.countPages());
      if (!exists.some(Boolean))
        throw Error("Escribe páginas válidas, por ejemplo 1, 3-5.");
      const status = !exists[0] ? "added" : !exists[1] ? "removed" : "same";
      if (!detail && status !== "same") return { status, path: "" };
      for (const [i, doc] of pair.entries())
        if (exists[i]) pages.push(doc.loadPage(index));
      const sizes = pages.map(dimensions);
      const scale = 1400 / Math.max(...sizes.flat());
      for (const p of pages)
        pix.push(
          p.toPixmap(
            mu.Matrix.scale(scale, scale),
            mu.ColorSpace.DeviceRGB,
            false,
            true,
          ),
        );
      const path = pix.length === 2 ? differences(pix[0], pix[1], detail) : "";
      const resized =
        sizes.length === 2 &&
        sizes[0].some((n, i) => Math.abs(n - sizes[1][i]) > 0.01);
      const result: Diff = {
        status: path || resized ? "changed" : status,
        path: detail ? path : "",
      };
      if (detail) {
        const image = (p: Pixmap): VisualPage => ({
          width: p.getWidth(),
          height: p.getHeight(),
          png: p.asPNG().slice(),
        });
        if (exists[0]) result.left = image(pix[0]);
        if (exists[1]) result.right = image(pix.at(-1)!);
      }
      return result;
    } finally {
      for (const p of pix) p.destroy();
      for (const p of pages) p.destroy();
    }
  }
  return { begin, inspect, close };
}
