import test from "node:test";
import assert from "node:assert/strict";
import { createComparison } from "../src/compare.ts";
import { source, demo, exportPdf } from "../src/pdf.ts";
const original = demo();
const src = source(original);
const pages = [0, 1, 2].map((index) => ({
  key: String(index),
  index,
  rotation: 0,
  source: 0,
  marks: [],
}));
test("visual comparison detects edits including drawings, rotation, removed and appended pages", () => {
  const work = createComparison();
  const edited = [
    pages[0],
    {
      ...pages[1],
      marks: [
        {
          type: "ink",
          width: 3,
          points: [
            [40, 50],
            [160, 130],
          ],
          color: "#0000ff",
        },
      ],
    },
    { ...pages[2], rotation: 90 },
  ];
  try {
    assert.deepEqual(
      work.begin({ sources: [src], pages: edited }, original),
      [3, 3],
    );
    assert.equal(work.inspect(0, false).status, "same");
    const diff = work.inspect(1, true);
    assert.equal(diff.status, "changed");
    assert.ok(
      diff.left.png.length > 100 &&
        diff.right.png.length > 100 &&
        diff.path.startsWith("M"),
    );
    assert.equal(work.inspect(2, false).status, "changed");
    const shorter = exportPdf([src], pages.slice(0, 1), true);
    work.begin(original, shorter);
    assert.equal(work.inspect(1, false).status, "removed");
    work.begin(shorter, original);
    assert.equal(work.inspect(2, true).status, "added");
    assert.throws(() => work.begin(original, new Uint8Array([0])));
    work.begin(original, original);
    assert.equal(work.inspect(0, true).path, "");
  } finally {
    work.close();
  }
});
