export type Point = [number, number];
export type Source = { bytes: Uint8Array<ArrayBuffer>; count: number };
export type Dimensions = { width: number; height: number };
export type TextStyle = {
  x: number;
  y: number;
  size: number;
  color: string;
  face: string;
  text: string;
};
export type Line = TextStyle & {
  id: number;
  box: number[];
  fontName?: string;
  resource?: string;
  codes?: string;
};
export type TextMark = TextStyle & {
  type: "text";
  original?: Line;
  opacity?: number;
  w: number;
  h: number;
};
export type Photo = {
  type: "image";
  signature?: boolean;
  bytes: Uint8Array<ArrayBuffer>;
  x: number;
  y: number;
  w: number;
  h: number;
};
export type Rectangle = {
  type: "cover" | "highlight";
  x: number;
  y: number;
  w: number;
  h: number;
};
export type Ink = {
  type: "ink";
  points: Point[];
  color: string;
  width: number;
};
export type Movable = TextMark | Photo;
export type Mark = Movable | Rectangle | Ink;
export type Page = {
  key: string;
  index: number;
  source: number;
  rotation: number;
  marks: Mark[];
  answers?: Answers;
};
export type Preview = Dimensions & {
  lines: Line[];
  fields: FormField[];
  png: Uint8Array<ArrayBuffer>;
};
export type Session = {
  pages: Page[];
  sources: Source[];
  title: string;
  index: number;
};
export type Settings = {
  compression: "normal" | "optimized" | "small";
  watermark: string;
  numbering: boolean;
};
export const defaults: Settings = {
  compression: "optimized",
  watermark: "",
  numbering: false,
};
export const families = [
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
export function message(e: unknown) {
  return e instanceof Error ? e.message : String(e);
}
export function movable(m: Mark): m is Movable {
  return m.type === "text" || m.type === "image";
}
export const latin = Array.from(
  new TextDecoder("windows-1252").decode(
    Uint8Array.from({ length: 256 }, (_, i) => i),
  ),
);
export function encode(text: string) {
  return Array.from(text, (ch) => {
    const n = latin.indexOf(ch);
    if (n < 32)
      throw Error("Carácter no compatible con la fuente latina: " + ch);
    return n.toString(16).padStart(2, "0");
  }).join("");
}

export type Answers = [string, string][];
export type FormField = {
  name: string;
  label: string;
  value: string;
  kind: "text" | "checkbox" | "radio" | "choice";
  box: number[];
  option?: string;
  choices?: { label: string; value: string }[];
  maxLength?: number;
  multiline?: boolean;
  required: boolean;
};
