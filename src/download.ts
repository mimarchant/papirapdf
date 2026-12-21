export function downloadFile(
  bytes: Uint8Array<ArrayBuffer>,
  fileName: string,
  type: string,
) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([bytes], { type }));
  a.download = fileName;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
export const wordType =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
