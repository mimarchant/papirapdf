import mu, { type PDFPage } from "mupdf";
import zip from "zlibjs/bin/zip.min.js";

const encoder = new TextEncoder();
const rel =
  "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const drawing = "http://schemas.openxmlformats.org/drawingml/2006";
const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const relationships = (body: string) =>
  xml +
  '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
  body +
  "</Relationships>";

type Box = { x: number; y: number; w: number; h: number };
type Line = {
  text: string;
  bbox: Box;
  font?: { size: number; weight: string; style: string };
};
type Block = { type: "text"; lines: Line[] } | { type: "image"; bbox: Box };

function paragraph(text: string, font?: Line["font"]) {
  const escaped = text
    .replace(
      /[^\u0009\u000A\u000D\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu,
      "",
    )
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
  const size = Math.max(12, Math.min(96, Math.round((font?.size || 11) * 2)));
  const style =
    (font?.weight === "bold" ? "<w:b/>" : "") +
    (font?.style === "italic" ? "<w:i/>" : "");
  return (
    '<w:p><w:pPr><w:spacing w:after="40"/></w:pPr><w:r><w:rPr>' +
    style +
    '<w:sz w:val="' +
    size +
    '"/></w:rPr><w:t xml:space="preserve">' +
    escaped +
    "</w:t></w:r></w:p>"
  );
}

// Render only the visible region so cropped photos stay cropped and rotations are applied.
function picture(page: PDFPage, box: Box) {
  const scale = Math.min(3, 2000 / Math.max(box.w, box.h));
  const pix = new mu.Pixmap(
    mu.ColorSpace.DeviceRGB,
    [0, 0, Math.ceil(box.w * scale), Math.ceil(box.h * scale)],
    false,
  );
  try {
    pix.clear(255);
    const device = new mu.DrawDevice(mu.Matrix.identity, pix);
    try {
      page.run(device, [scale, 0, 0, scale, -box.x * scale, -box.y * scale]);
      device.close();
    } finally {
      device.destroy();
    }
    return pix.asJPEG(86, false).slice();
  } finally {
    pix.destroy();
  }
}

// Minimal Office Open XML package. All relationships are internal, including images.
class WordDocument {
  archive = new zip.Zlib.Zip();
  images: string[] = [];
  pages: string[] = [];
  add(name: string, data: string | Uint8Array) {
    this.archive.addFile(
      typeof data === "string" ? encoder.encode(data) : data,
      {
        filename: encoder.encode(name),
        compressionMethod: typeof data === "string" ? 8 : 0,
      },
    );
  }
  image(page: PDFPage, box: Box) {
    const id = this.images.length + 1;
    const file = "media/image" + id + ".jpg";
    this.add("word/" + file, picture(page, box));
    this.images.push(
      `<Relationship Id="img${id}" Type="${rel}/image" Target="${file}"/>`,
    );
    // 1 point = 12700 EMU. Fit within the A4 text area.
    const scale = 12700 * Math.min(1, 520 / box.w, 740 / box.h);
    const extent = `cx="${Math.round(box.w * scale)}" cy="${Math.round(box.h * scale)}"`;
    return `<w:p><w:r><w:drawing><wp:inline><wp:extent ${extent}/><wp:docPr id="${id}" name="Image ${id}"/>
      <a:graphic><a:graphicData uri="${drawing}/picture"><pic:pic>
      <pic:nvPicPr><pic:cNvPr id="${id}" name="Image ${id}"/><pic:cNvPicPr/></pic:nvPicPr>
      <pic:blipFill><a:blip r:embed="img${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>
      <pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext ${extent}/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr>
      </pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
  }
  page(page: PDFPage) {
    const [x, y, right, bottom] = page.getBounds();
    const text = page.toStructuredText("preserve-images");
    try {
      const blocks: Block[] = JSON.parse(text.asJSON()).blocks;
      const lines = blocks
        .flatMap((b) => (b.type === "text" ? b.lines : []))
        .filter((l) => l.text.trim());
      if (!lines.length) {
        this.pages.push(
          this.image(page, { x, y, w: right - x, h: bottom - y }),
        );
        return;
      }
      const entries = lines.map((l) => ({
        box: l.bbox,
        content: paragraph(l.text, l.font),
      }));
      for (const block of blocks) {
        if (block.type !== "image") continue;
        const b = block.bbox,
          left = Math.max(x, b.x),
          top = Math.max(y, b.y);
        const box = {
          x: left,
          y: top,
          w: Math.min(right, b.x + b.w) - left,
          h: Math.min(bottom, b.y + b.h) - top,
        };
        if (box.w >= 2 && box.h >= 2)
          entries.push({ box, content: this.image(page, box) });
      }
      entries.sort((a, b) => a.box.y - b.box.y || a.box.x - b.box.x);
      this.pages.push(entries.map((e) => e.content).join(""));
    } finally {
      text.destroy();
    }
  }
  finish() {
    this.add(
      "[Content_Types].xml",
      xml +
        `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
      <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
      <Default Extension="xml" ContentType="application/xml"/><Default Extension="jpg" ContentType="image/jpeg"/>
      <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`,
    );
    this.add(
      "_rels/.rels",
      relationships(
        `<Relationship Id="doc" Type="${rel}/officeDocument" Target="word/document.xml"/>`,
      ),
    );
    this.add(
      "word/_rels/document.xml.rels",
      relationships(this.images.join("")),
    );
    const body = this.pages.join('<w:p><w:r><w:br w:type="page"/></w:r></w:p>');
    this.add(
      "word/document.xml",
      xml +
        `<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="${rel}" xmlns:wp="${drawing}/wordprocessingDrawing" xmlns:a="${drawing}/main" xmlns:pic="${drawing}/picture"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="720" w:right="720" w:bottom="720" w:left="720" w:header="360" w:footer="360" w:gutter="0"/></w:sectPr></w:body></w:document>`,
    );
    return this.archive.compress();
  }
}

export function pdfToWord(bytes: Uint8Array<ArrayBuffer>) {
  const pdf = new mu.PDFDocument(bytes);
  const doc = new WordDocument();
  try {
    for (let i = 0; i < pdf.countPages(); i++) {
      const page = pdf.loadPage(i);
      try {
        doc.page(page);
      } finally {
        page.destroy();
      }
    }
    return doc.finish();
  } finally {
    pdf.destroy();
  }
}

export function textToWord(text: string) {
  const doc = new WordDocument();
  doc.pages.push(
    text
      .split(/\r?\n/)
      .map((line) => paragraph(line))
      .join(""),
  );
  return doc.finish();
}
