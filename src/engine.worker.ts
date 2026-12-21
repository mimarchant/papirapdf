import { createSearchable } from "./searchable";
import { rectify, type Quad } from "./perspective";
import { pdfToWord, textToWord } from "./word";
import { createComparison } from "./compare";
import { expose, transfer } from "comlink";
import {
  demo,
  source,
  preview,
  replaceText,
  exportPdf,
  imagePdf,
  metrics,
} from "./pdf";
import type { Page, Source, Settings } from "./model";

const comparison = createComparison();
const searchable = createSearchable();
const engine = {
  beginSearchable: searchable.begin,
  applySearchable: searchable.apply,
  closeSearchable: searchable.close,
  renderSearchable(id: number, index: number) {
    const image = searchable.render(id, index);
    return image ? transfer(image, [image.buffer]) : null;
  },
  finishSearchable(id: number) {
    const output = searchable.finish(id);
    return transfer(output, [output.buffer]);
  },
  beginComparison: comparison.begin,
  inspectComparison: comparison.inspect,
  closeComparison: comparison.close,
  metrics,
  straighten(input: ImageData, quad: Quad, gray: boolean) {
    const result = rectify(input, quad, gray);
    return transfer(result, [result.data.buffer]);
  },
  load(bytes: Uint8Array<ArrayBuffer>, kind: "pdf" | "image" | "demo") {
    const src = source(
      kind === "demo"
        ? demo(bytes)
        : kind === "image"
          ? imagePdf(bytes)
          : bytes,
    );
    return transfer(src, [src.bytes.buffer]);
  },
  render(src: Source, item: Page, limit: number, detect: boolean) {
    const result = preview(src, item, limit, detect);
    return transfer(result, [result.png.buffer]);
  },
  replaceText,
  word(sources: Source[], items: Page[]) {
    const result = pdfToWord(exportPdf(sources, items, false));
    return transfer(result, [result.buffer]);
  },
  wordFromText(text: string) {
    const result = textToWord(text);
    return transfer(result, [result.buffer]);
  },
  export(
    sources: Source[],
    items: Page[],
    options: Settings,
    png: boolean,
    password?: string,
  ) {
    const bytes = exportPdf(sources, items, options, password);
    const result = png
      ? preview(source(bytes), { index: 0, marks: [] }, 2400, false).png
      : bytes;
    return transfer(result, [result.buffer]);
  },
};
export type Engine = typeof engine;
expose(engine);
