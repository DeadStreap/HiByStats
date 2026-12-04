/* Tiny IndexedDB wrapper. Stores: covers, handles, snapshots, settings. */

const DB_NAME = 'hiby-itogi';
const DB_VERSION = 2;

let dbPromise = null;

export function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      const rq = indexedDB.open(DB_NAME, DB_VERSION);
      rq.onupgradeneeded = () => {
        const db = rq.result;
        if (!db.objectStoreNames.contains('covers')) db.createObjectStore('covers');
        if (!db.objectStoreNames.contains('handles')) db.createObjectStore('handles');
        if (!db.objectStoreNames.contains('snapshots')) db.createObjectStore('snapshots');
        if (!db.objectStoreNames.contains('settings')) db.createObjectStore('settings');
      };
      rq.onsuccess = () => resolve(rq.result);
      rq.onerror = () => resolve(null);
      rq.onblocked = () => resolve(null);
    } catch (e) {
      resolve(null);
    }
  });
  return dbPromise;
}

function txDone(tx) {
  return new Promise((resolve) => {
    tx.oncomplete = () => resolve(true);
    tx.onerror = () => resolve(false);
    tx.onabort = () => resolve(false);
  });
}

export async function idbGet(store, key) {
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(store, 'readonly');
      const rq = tx.objectStore(store).get(key);
      rq.onsuccess = () => resolve(rq.result ?? null);
      rq.onerror = () => resolve(null);
    } catch (e) { resolve(null); }
  });
}

export async function idbPut(store, value, key) {
  const db = await openDb();
  if (!db) return false;
  try {
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).put(value, key);
    return await txDone(tx);
  } catch (e) { return false; }
}

export async function idbDelete(store, key) {
  const db = await openDb();
  if (!db) return false;
  try {
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).delete(key);
    return await txDone(tx);
  } catch (e) { return false; }
}

export async function idbGetAll(store) {
  const db = await openDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const out = [];
      const tx = db.transaction(store, 'readonly');
      const rq = tx.objectStore(store).openCursor();
      rq.onsuccess = () => {
        const c = rq.result;
        if (!c) { resolve(out); return; }
        out.push(c.value);
        c.continue();
      };
      rq.onerror = () => resolve(out);
    } catch (e) { resolve([]); }
  });
}

export async function idbGetAllEntries(store) {
  const db = await openDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const out = [];
      const tx = db.transaction(store, 'readonly');
      const rq = tx.objectStore(store).openCursor();
      rq.onsuccess = () => {
        const c = rq.result;
        if (!c) { resolve(out); return; }
        out.push({ key: c.key, value: c.value });
        c.continue();
      };
      rq.onerror = () => resolve(out);
    } catch (e) { resolve([]); }
  });
}

export async function idbClear(store) {
  const db = await openDb();
  if (!db) return false;
  try {
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).clear();
    return await txDone(tx);
  } catch (e) { return false; }
}
