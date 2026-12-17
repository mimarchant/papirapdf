import type { Session } from "./model";
// One opt-in recovery slot. Closing a tab doesn't transmit the document.
async function operation<T>(task: (s: IDBObjectStore) => IDBRequest<T>) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open("papira", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("sessions");
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction("sessions", "readwrite");
      const response = task(tx.objectStore("sessions"));
      tx.oncomplete = () => resolve(response.result);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}
export const readDraft = () =>
  operation<Session | undefined>((s) => s.get("active"));
export const writeDraft = (value: Session) =>
  operation((s) => s.put(value, "active"));
export const deleteDraft = () => operation((s) => s.delete("active"));
