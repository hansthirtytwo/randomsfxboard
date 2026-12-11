import type { StoredSound } from "./types"

// Audio files are too big for localStorage, so sounds live in IndexedDB.
const DB_NAME = "sfx-board"
const STORE = "sounds"

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => {
      req.result.createObjectStore(STORE, { keyPath: "id" })
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function run<T>(
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  const db = await open()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, mode)
    const req = fn(tx.objectStore(STORE))
    tx.oncomplete = () => {
      db.close()
      resolve(req.result)
    }
    tx.onerror = () => reject(tx.error)
  })
}

export const db = {
  all: () => run<StoredSound[]>("readonly", (s) => s.getAll()),
  get: (id: string) => run<StoredSound | undefined>("readonly", (s) => s.get(id)),
  put: (sound: StoredSound) => run("readwrite", (s) => s.put(sound)),
  remove: (id: string) => run("readwrite", (s) => s.delete(id)),
}
