/*
  Borradores en el dispositivo: lo que cargaste sin cuenta (un tema con su mp3 y su tapa, o un posteo)
  queda guardado mientras creás la cuenta, y se recupera al volver. Usa IndexedDB, que sí guarda archivos.
*/

const DB = "mute-borradores";
const STORE = "borradores";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const req = fn(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } finally {
    db.close();
  }
}

export async function saveDraft<T>(key: string, value: T) {
  try {
    await run("readwrite", (s) => s.put({ value, savedAt: Date.now() }, key));
    return true;
  } catch {
    return false;
  }
}

/** Devuelve el borrador si existe y tiene menos de 7 días. */
export async function loadDraft<T>(key: string): Promise<T | null> {
  try {
    const row = (await run("readonly", (s) => s.get(key))) as { value: T; savedAt: number } | undefined;
    if (!row) return null;
    if (Date.now() - row.savedAt > 7 * 24 * 3600 * 1000) {
      await clearDraft(key);
      return null;
    }
    return row.value;
  } catch {
    return null;
  }
}

export async function clearDraft(key: string) {
  try {
    await run("readwrite", (s) => s.delete(key));
  } catch {
    /* no pasa nada */
  }
}
