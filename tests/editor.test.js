import test from "node:test";
import assert from "node:assert/strict";
import {
  source,
  demo,
  preview,
  exportPdf,
  measure,
  replaceText,
} from "../src/pdf.ts";
const doc = source(demo());
function page(index = 0, source = 0) {
  return { index, source, rotation: 0, marks: [] };
}
function read(src, item = page()) {
  return preview(src, item, 240).lines;
}
test("replaces selectable text without retaining the original line", () => {
  const item = page(),
    before = read(doc);
  const old = before.find((l) => l.text === "Patagonia");
  const text = "Cliente: Sofía Muñoz";
  item.marks.push({ ...old, original: old, text, type: "text" });
  const after = read(source(exportPdf([doc], [item], true))).map((l) => l.text);
  assert.ok(after.includes(text));
  assert.ok(!after.some((t) => t.includes("Patagonia")));
  assert.ok(after.includes("Entre montañas y glaciares"));
  assert.equal(after.length, before.length);
});
test("deletes a line, inserts multiline text, preserves the adjacent line", () => {
  const item = page();
  const old = read(doc)[4];
  item.marks.push(
    { ...old, type: "text", text: "", original: old },
    {
      type: "text",
      text: "Línea uno\nLínea dos",
      color: "#125558",
      x: 50,
      y: 500,
      face: "Helvetica",
      size: 13,
    },
  );
  const result = read(source(exportPdf([doc], [item], false))).map(
    (l) => l.text,
  );
  assert.ok(!result.includes(old.text));
  assert.ok(result.includes("Línea dos"));
  assert.ok(result.includes(read(doc)[5].text));
});
test("merges, reorders, rotates and omits pages", () => {
  const out = source(
    exportPdf([doc, doc], [{ ...page(1, 1), rotation: 90 }, page(0)], true),
  );
  assert.equal(out.count, 2);
  const first = preview(out, page(), 130);
  assert.ok(first.width > first.height);
  assert.ok(read(out, page(1)).some((l) => l.text === "Patagonia"));
});
test("unsupported characters are reported instead of being silently lost", () => {
  assert.throws(() => measure("😃", "Helvetica", 12), /Carácter/);
});
test("replacement spans pages, and never mutates the input", () => {
  const items = [page(0), page(1), page(2)];
  const { list, count } = replaceText([doc], items, "Patagonia", "Aysén");
  assert.equal(count, 2);
  assert.equal(items[0].marks.length, 0);
  const after = source(exportPdf([doc], list, true));
  assert.ok(read(after).some((m) => m.text === "Aysén"));
  assert.ok(read(after, page(2)).some((m) => m.text.includes("Aysén chilena")));
  assert.throws(
    () => replaceText([doc], list, "Aysén", "A".repeat(90)),
    /margen/,
  );
});
import { dragGroup, resizeImage } from "../src/geometry.ts";
test("moving an image and text preserves spacing, snapping the group to center", () => {
  const items = [
    { x: 0, y: 0, w: 100, h: 120, type: "image" },
    { x: 120, y: 40, w: 30, h: 20, size: 15, type: "text" },
  ];
  const { guideX, next } = dragGroup(items, [0, 1], 23, 0, {
    width: 200,
    height: 300,
  });
  assert.ok(guideX);
  assert.equal(next[0].x, 25);
  assert.equal(next[1].x - next[0].x, 120);
  const r = resizeImage(items[0], 350, 450, { width: 200, height: 300 });
  assert.equal(r.w, 200);
  assert.equal(r.h, 240);
});

import mu from "mupdf";
import { imagePdf } from "../src/pdf.ts";
import { defaults } from "../src/model.ts";

test("matches a WinAnsi font and retains the original face after replacement", () => {
  const old = read(doc).find((l) => l.text === "Patagonia");
  assert.ok(old.resource);
  assert.ok(old.codes.includes("P"));
  const item = page();
  item.marks.push({ ...old, original: old, type: "text", text: "Patago" });
  const after = read(source(exportPdf([doc], [item], defaults)));
  const line = after.find((l) => l.text === "Patago");
  assert.equal(line.fontName, "Times-Bold");
  assert.equal(line.size, old.size);
  assert.equal(line.color, old.color);
});
test("stamps and numbers the selection in output order, keeping originals intact", () => {
  const items = [{ ...page(2), rotation: 90 }, page(0)];
  const result = source(
    exportPdf([doc], items, {
      ...defaults,
      watermark: "BORRADOR",
      numbering: true,
    }),
  );
  assert.equal(result.count, 2);
  for (let i = 0; i < 2; i++) {
    const lines = read(result, page(i)).map((l) => l.text.replaceAll(" ", ""));
    assert.ok(lines.includes("BORRADOR"));
    assert.ok(lines.includes(i + 1 + "/2"));
  }
  assert.ok(!read(doc).some((l) => l.text === "BORRADOR"));
  assert.throws(() => exportPdf([doc], [], defaults), /al menos una/);
});
test("imports an image at its aspect ratio and reduces large RGB streams on request", () => {
  const pix = new mu.Pixmap(mu.ColorSpace.DeviceRGB, [0, 0, 600, 300], false);
  const data = pix.getPixels();
  let x = 37;
  for (let i = 0; i < data.length; i++) {
    x = (Math.imul(1664525, x) + 1013904223) >>> 0;
    data[i] = x >>> 24;
  }
  const photo = source(imagePdf(pix.asPNG().slice()));
  pix.destroy();
  const full = exportPdf([photo], [page()], defaults);
  const small = exportPdf([photo], [page()], {
    ...defaults,
    compression: "small",
  });
  assert.ok(small.length < full.length);
  const { width, height } = preview(source(small), page(), 120);
  assert.equal(width / height, 2);
});
