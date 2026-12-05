import type { SessionRecord } from "../types";

const DB_NAME = "koastride";
const STORE = "sessions";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const store = db.createObjectStore(STORE, { keyPath: "id" });
        store.createIndex("byEnded", "endedAt");
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Could not open local storage."));
  });
}

export async function saveSession(record: SessionRecord): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(record);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Could not save the session."));
  });
  db.close();
}

export async function latestSession(): Promise<SessionRecord | null> {
  const db = await openDb();
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, "readonly");
      const request = tx.objectStore(STORE).index("byEnded").openCursor(null, "prev");
      request.onsuccess = () => {
        const cursor = request.result;
        resolve(cursor ? (cursor.value as SessionRecord) : null);
      };
      request.onerror = () => reject(request.error ?? new Error("Could not read sessions."));
    });
  } finally {
    db.close();
  }
}
