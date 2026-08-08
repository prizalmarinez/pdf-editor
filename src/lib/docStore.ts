import { uid } from "@/lib/cn";

/** A locally-stored PDF document. Bytes live in IndexedDB — nothing is ever
 * sent to the API. `edited` is the version produced by the editor; when null
 * the original upload is the current version. */
export type DocRecord = {
  id: string;
  title: string;
  original: Blob;
  edited: Blob | null;
  pageCount: number;
  sizeBytes: number;
  createdAt: number;
  updatedAt: number;
};

const DB_NAME = "life-log-docs";
const STORE = "documents";

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE)) {
          db.createObjectStore(STORE, { keyPath: "id" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

function run<T>(
  mode: IDBTransactionMode,
  fn: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return openDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(STORE, mode);
        const req = fn(tx.objectStore(STORE));
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      }),
  );
}

export function createDocId(): string {
  return uid("doc");
}

export function listDocs(): Promise<DocRecord[]> {
  return run("readonly", (s) => s.getAll());
}

export function getDoc(id: string): Promise<DocRecord | undefined> {
  return run("readonly", (s) => s.get(id));
}

export function putDoc(record: DocRecord): Promise<void> {
  return run("readwrite", (s) => s.put(record)).then(() => undefined);
}

export function deleteDoc(id: string): Promise<void> {
  return run("readwrite", (s) => s.delete(id));
}
