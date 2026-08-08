/** A reusable signing stamp — either hand-drawn in the signature pad or
 * uploaded as a PNG. Images live as data URLs in IndexedDB so they persist
 * locally across sessions; nothing is ever sent to the API. */
export type StampKind = "drawn" | "uploaded";

export type StampRecord = {
  id: string;
  kind: StampKind;
  name: string;
  dataUrl: string;
  aspect: number; // width / height
  createdAt: number;
};

const DB_NAME = "life-log-stamps";
const STORE = "stamps";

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

export function listStamps(): Promise<StampRecord[]> {
  return run("readonly", (s) => s.getAll());
}

export function putStamp(record: StampRecord): Promise<void> {
  return run("readwrite", (s) => s.put(record)).then(() => undefined);
}

export function deleteStamp(id: string): Promise<void> {
  return run("readwrite", (s) => s.delete(id));
}

/** Reads an image file as a PNG data URL plus its intrinsic aspect ratio,
 * so stamps keep their proportions when placed on the page. */
export function readImageFile(
  file: File,
): Promise<{ dataUrl: string; aspect: number }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result);
      const img = new Image();
      img.onload = () => {
        if (img.naturalWidth === 0 || img.naturalHeight === 0) {
          reject(new Error("Could not read this image"));
          return;
        }
        resolve({ dataUrl, aspect: img.naturalWidth / img.naturalHeight });
      };
      img.onerror = () => reject(new Error("Could not read this image"));
      img.src = dataUrl;
    };
    reader.onerror = () => reject(new Error("Could not read this file"));
    reader.readAsDataURL(file);
  });
}

/** True when the file's header matches the PNG signature (89 50 4E 47 0D 0A
 * 1A 0A), regardless of extension or declared MIME type. */
export async function isPngFile(file: File): Promise<boolean> {
  const buf = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  return (
    buf.length === 8 &&
    buf[0] === 0x89 &&
    buf[1] === 0x50 && // P
    buf[2] === 0x4e && // N
    buf[3] === 0x47 && // G
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  );
}
