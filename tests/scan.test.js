import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import mu from "mupdf";
import {
  detectPaper,
  rectify,
  fullFrame,
  rotateQuad,
  validQuad,
} from "../src/perspective.ts";
import { createSearchable } from "../src/searchable.ts";
import { imagePdf, source, exportPdf, preview } from "../src/pdf.ts";

function photo(width, height, pixel) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      data.set([...pixel(x, y), 255], 4 * (y * width + x));
  return { width, height, data };
}

test("detects light and dark paper and falls back for low contrast", () => {
  for (const brightness of [10, 240, 225]) {
    const img = photo(160, 120, (x, y) => {
      const v =
        y >= 12 && y < 108 && x >= 40 - y / 4 && x < 120 + y / 4
          ? brightness
          : brightness === 240
            ? 10
            : 240;
      return [v, v, v];
    });
    const q = detectPaper(img);
    if (brightness === 225) assert.equal(q, null);
    else {
      assert.ok(q && validQuad(q));
      assert.ok(Math.abs(q[0][0] - 37 / 160) < 0.015);
      assert.ok(Math.abs(q[2][0] - 147 / 160) < 0.015);
      const corrected = rectify(img, q);
      assert.ok(
        corrected.data.filter((v, i) => i % 4 === 0 && v === brightness)
          .length >
          corrected.width * corrected.height * 0.94,
      );
    }
  }
});

test("perspective preserves a full photo, maps all corners and rejects crossed edges", () => {
  const img = photo(200, 160, (x, y) => [x, y, 100]);
  assert.deepEqual(rectify(img, fullFrame()), img);
  const q = [
    [0.25, 0.125],
    [0.75, 0.125],
    [0.875, 0.875],
    [0.125, 0.875],
  ];
  const { width: w, height: h, data } = rectify(img, q);
  for (const [i, offset] of [0, w - 1, w * h - 1, w * (h - 1)].entries()) {
    assert.ok(Math.abs(data[4 * offset] - 200 * q[i][0]) < 2);
    assert.ok(Math.abs(data[4 * offset + 1] - 160 * q[i][1]) < 2);
  }
  assert.deepEqual(rotateQuad(rotateQuad(rotateQuad(rotateQuad(q)))), q);
  assert.throws(() => rectify(img, [q[0], q[2], q[1], q[3]]), /esquinas/);
});

test("rotated OCR stays invisible, aligned and searchable without duplicate words on re-export", () => {
  const img = source(
    imagePdf(
      new Uint8Array(
        readFileSync(new URL("../public/papira.jpg", import.meta.url)),
      ),
    ),
  );
  const item = { index: 0, source: 0, marks: [], rotation: 0 };
  const pages = [{ ...item, rotation: 90 }];
  const before = source(exportPdf([img], pages, false));
  const job = createSearchable();
  job.begin(1, [img], pages);
  job.close(1);
  job.begin(2, [img], pages);
  job.close(1);
  assert.throws(() => job.render(1, 0), /cancelado/);
  const png = job.render(2, 0);
  const width = new DataView(png.buffer, png.byteOffset).getUint32(16);
  const tsv = "5\t1\t1\t1\t1\t1\t90\t120\t210\t36\t98\tÑandú";
  assert.equal(job.apply(2, 0, tsv), "added");
  const output = source(job.finish(2));
  assert.ok(
    Buffer.from(preview(before, item, 300, false).png).equals(
      preview(output, item, 300, false).png,
    ),
  );
  job.begin(3, [output], [item]);
  assert.ok(job.render(3, 0));
  assert.equal(job.apply(3, 0, tsv), "native");
  const doc = new mu.PDFDocument(job.finish(3)),
    p = doc.loadPage(0),
    text = p.toStructuredText();
  try {
    const hits = text.search("Ñandú");
    assert.equal(hits.length, 1, text.asText());
    const [left, , right] = p.getBounds();
    assert.ok(
      Math.abs(hits[0][0][0] - (left + (90 * (right - left)) / width)) < 1,
    );
  } finally {
    text.destroy();
    p.destroy();
    doc.destroy();
  }
});
