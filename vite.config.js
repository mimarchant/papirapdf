import { defineConfig, normalizePath } from "vite";
import vue from "@vitejs/plugin-vue";
import { viteSingleFile } from "vite-plugin-singlefile";
import { build } from "esbuild";
import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// A classic, self-contained Blob worker also works from file://. MuPDF uses
// top-level await, so initialize inside an async closure before accepting calls.
function localEngine() {
  const id = "virtual:papira-engine";
  return {
    name: "papira-local-engine",
    resolveId(specifier) {
      if (specifier === "virtual:papira-wasm") {
        const dir = dirname(fileURLToPath(import.meta.resolve("mupdf")));
        return normalizePath(join(dir, "mupdf-wasm.wasm")) + "?url";
      }
      if (specifier === id) return "\0" + id;
    },
    async load(specifier) {
      if (specifier !== "\0" + id) return;
      const result = await build({
        entryPoints: ["src/engine.worker.ts"],
        platform: "browser",
        bundle: true,
        write: false,
        format: "esm",
        target: "esnext",
        metafile: true,
        minify: true,
        legalComments: "inline",
        external: ["node:fs", "module"],
        define: { "import.meta.url": "self.location.href" },
      });
      for (const path of Object.keys(result.metafile.inputs))
        if (path.startsWith("src/")) this.addWatchFile(resolve(path));
      const code = `self.onmessage = ({data}) => {
 self.onmessage = null;
 (async()=>{self.$libmupdf_wasm_Module={locateFile:name=>name,wasmBinary:new Uint8Array(data)};
 ${result.outputFiles[0].text}
 self.postMessage("ready")})().catch(err=>self.postMessage({error:String(err)}))
 }`;
      return "export default " + JSON.stringify(code);
    },
  };
}
export default defineConfig(({ mode }) => {
  const offline = mode === "offline";
  return {
    assetsInclude: ["**/*.traineddata.gz"],
    plugins: [
      localEngine(),
      // Use the same scoped CSS IDs in the prerender server and the client build.
      vue({ features: { componentIdGenerator: "filepath" } }),
      offline && viteSingleFile(),
      {
        name: "papira-icon",
        transformIndexHtml() {
          const href = offline
            ? "data:image/svg+xml," +
              encodeURIComponent(readFileSync("public/favicon.svg", "utf8"))
            : "/favicon.svg";
          return [
            {
              tag: "link",
              attrs: { rel: "icon", type: "image/svg+xml", href },
            },
          ];
        },
      },
    ],
    appType: mode === "production" ? "mpa" : "spa",
    publicDir: offline ? false : "public",
    build: { target: "esnext", outDir: offline ? "dist-offline" : "dist" },
  };
});
