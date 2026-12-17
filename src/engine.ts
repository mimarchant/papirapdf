import { wrap } from "comlink";
import script from "virtual:papira-engine";
import type { Engine } from "./engine.worker";
import { encode, latin } from "./model";
const url = URL.createObjectURL(
  new Blob([script], { type: "text/javascript" }),
);
const worker = new Worker(url);
await new Promise<void>((resolve, reject) => {
  worker.onerror = () => reject(Error("No se pudo iniciar el motor PDF"));
  worker.onmessage = ({ data }) =>
    data === "ready" ? resolve() : reject(Error(data.error));
}).finally(() => URL.revokeObjectURL(url));
worker.onmessage = null;
export const engine = wrap<Engine>(worker);
const widths = await engine.metrics();
export function measure(text: string, face: string, size: number) {
  encode(text);
  return Array.from(text).reduce(
    (w, c) => w + widths[face][latin.indexOf(c)] * size,
    0,
  );
}
