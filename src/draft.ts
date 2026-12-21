import type { Session } from "./model";
// One opt-in recovery slot. Closing a tab doesn't transmit the document.
async function operation<T>(
  task: (s: IDBObjectStore) => IDBRequest<T>,
  mode: IDBTransactionMode = "readwrite",
) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open("papira", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("sessions");
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction("sessions", mode);
      const response = task(tx.objectStore("sessions"));
      tx.oncomplete = () => resolve(response.result);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
// The home page only needs a label. Older sessions have no title key,
// so check for their presence without cloning the PDF into memory.
export async function draftLabel() {
  const label = await operation<string | undefined>(
    (s) => s.get("title"),
    "readonly",
  );
  if (label) return label;
  const exists = await operation((s) => s.count("active"), "readonly");
  return exists ? "el borrador local" : undefined;
}
export const readDraft = () =>
  operation<Session | undefined>((s) => s.get("active"), "readonly");
export const writeDraft = (value: Session) =>
  operation((s) => {
    s.put(value.title, "title");
    return s.put(value, "active");
  });
export const deleteDraft = () =>
  operation((s) => {
    s.delete("title");
    return s.delete("active");
  });

// Separate keys keep explicitly saved signatures independent of draft recovery.
export type SavedSignature = { id: string; name: string; png: Blob };
export const signatures = () =>
  operation<SavedSignature[]>(
    (s) => s.getAll(IDBKeyRange.bound("signature:", "signature:\uffff")),
    "readonly",
  );
export const saveSignature = (value: SavedSignature) =>
  operation((s) => s.put(value, "signature:" + value.id));
export const deleteSignature = (id: string) =>
  operation((s) => s.delete("signature:" + id));
