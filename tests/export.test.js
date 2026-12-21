import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import mu from "mupdf";
import archive from "zlibjs/bin/unzip.min.js";
import { demo, source, exportPdf, imagePdf } from "../src/pdf.ts";
import { pdfToWord, textToWord } from "../src/word.ts";

const getPage = (index, source = 0) => ({
  source,
  index,
  marks: [],
  rotation: 0,
});
const original = source(demo());
const xml = (bytes) =>
  new TextDecoder().decode(
    new archive.Zlib.Unzip(bytes).decompress("word/document.xml"),
  );

test("password-protected copies require the supplied password and preserve the page selection", () => {
  const password = 'Ñandú,=+"! 1234';
  const out = exportPdf([original], [getPage(1)], true, password);
  const protectedDoc = new mu.PDFDocument(out);
  try {
    assert.equal(protectedDoc.needsPassword(), true);
    assert.match(protectedDoc.getMetaData("encryption"), /256-bit AES/);
    assert.ok(protectedDoc.authenticatePassword(password));
    assert.equal(protectedDoc.countPages(), 1);
    const page = protectedDoc.loadPage(0);
    const content = page.toStructuredText();
    assert.match(content.asText(), /La ruta/);
    content.destroy();
    page.destroy();
  } finally {
    protectedDoc.destroy();
  }
  assert.equal(source(original.bytes).count, 3);
  for (const bad of ["", "  ", "a\0b", "ñ".repeat(64)]) {
    assert.throws(
      () => exportPdf([original], [getPage(0)], false, bad),
      /contraseña/,
    );
  }
});
test("DOCX carries the selected order, editable text, images and page breaks", () => {
  const photo = new Uint8Array(
    readFileSync(new URL("../public/papira.jpg", import.meta.url)),
  );
  const data = exportPdf(
    [source(demo(photo)), source(imagePdf(photo))],
    [getPage(2), getPage(0), getPage(0, 1)],
    false,
  );
  const word = pdfToWord(data);
  const body = xml(word);
  assert.match(body, /Bitácora[\s\S]*Entre montañas/);
  assert.equal(body.match(/w:type="page"/g).length, 2);
  assert.equal(body.match(/<w:drawing>/g).length, 3);
  const files = new archive.Zlib.Unzip(word);
  for (const image of ["image1.jpg", "image2.jpg", "image3.jpg"])
    assert.deepEqual(
      [...files.decompress("word/media/" + image).slice(0, 2)],
      [255, 216],
    );
  assert.match(body, /<w:b\/>/);
});
test("OCR text is escaped before writing Word paragraphs", () => {
  const body = xml(textToWord("José & <Sofía>\n€ 100\0"));
  assert.match(body, /José &amp; &lt;Sofía&gt;/);
  assert.match(body, /€ 100/);
  assert.ok(!body.includes("\0"));
  assert.equal(body.match(/<w:p>/g).length, 2);
});
