declare module "virtual:papira-engine" {
  const code: string;
  export default code;
}
declare module "virtual:papira-wasm" {
  const url: string;
  export default url;
}
declare module "zlibjs/bin/zip.min.js" {
  class Zip {
    addFile(
      bytes: Uint8Array,
      options: { filename: Uint8Array; compressionMethod: number },
    ): void;
    compress(): Uint8Array<ArrayBuffer>;
  }
  const zip: { Zlib: { Zip: typeof Zip } };
  export default zip;
}
