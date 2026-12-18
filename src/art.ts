import svg from "./patagonia.svg?raw";
export const landscape = "data:image/svg+xml," + encodeURIComponent(svg);
export async function artwork() {
  const img = new Image();
  img.src = landscape;
  await img.decode();
  const canvas = document.createElement("canvas");
  canvas.width = 1440;
  canvas.height = 630;
  canvas.getContext("2d")!.drawImage(img, 0, 0, 1440, 630);
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/jpeg", 0.91),
  );
  return new Uint8Array(await blob!.arrayBuffer());
}
