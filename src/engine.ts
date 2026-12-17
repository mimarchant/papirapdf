import { wrap, type Remote } from "comlink";
import wasmUrl from "virtual:papira-wasm";
import type { Engine } from "./engine.worker";
import { encode, latin } from "./model";

export let engine: Remote<Engine>;
let widths: ReturnType<Engine["metrics"]>;
let preparation: Promise<void> | undefined;

// Both the file picker and draft recovery wait for the same worker before
// publishing any pages to the editor. A failed download can be retried.
export function prepareEngine() {
  return (preparation ??= start().catch((cause) => {
    preparation = undefined;
    throw new Error(
      "No se pudo iniciar el editor. Comprueba tu conexión y vuelve a intentarlo.",
      { cause },
    );
  }));
}

async function start() {
  const [{ default: script }, bytes] = await Promise.all([
    import("virtual:papira-engine"),
    fetch(wasmUrl).then((response) => {
      if (!response.ok) throw Error("HTTP " + response.status);
      return response.arrayBuffer();
    }),
  ]);
  const url = URL.createObjectURL(
    new Blob([script], { type: "text/javascript" }),
  );
  let worker: Worker | undefined;
  try {
    const instance = (worker = new Worker(url));
    await new Promise<void>((resolve, reject) => {
      instance.onerror = () => reject(Error("No se pudo iniciar el motor PDF"));
      instance.onmessage = ({ data }) =>
        data === "ready" ? resolve() : reject(Error(data.error));
      instance.postMessage(bytes, [bytes]);
    });
    instance.onmessage = null;
    const remote = wrap<Engine>(instance);
    widths = await remote.metrics();
    engine = remote;
  } catch (e) {
    worker?.terminate();
    throw e;
  } finally {
    URL.revokeObjectURL(url);
  }
}
export function measure(text: string, face: string, size: number) {
  encode(text);
  return Array.from(text).reduce(
    (w, c) => w + widths[face][latin.indexOf(c)] * size,
    0,
  );
}
