// Kleiner IndexedDB-Wrapper für den Lernspeicher (bleibt im Browser erhalten)
const DB = 'altschrift-ki';
let dbp;

function open() {
  dbp ??= new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => {
      const db = r.result;
      if (!db.objectStoreNames.contains('examples')) db.createObjectStore('examples', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}

async function tx(store, mode, fn) {
  const db = await open();
  return new Promise((res, rej) => {
    const t = db.transaction(store, mode);
    const s = t.objectStore(store);
    let out;
    Promise.resolve(fn(s)).then(v => { out = v; });
    t.oncomplete = () => res(out);
    t.onerror = () => rej(t.error);
  });
}

const req = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });

export const kvGet = k => tx('kv', 'readonly', s => req(s.get(k)));
export const kvSet = (k, v) => tx('kv', 'readwrite', s => { s.put(v, k); });
export const kvDel = k => tx('kv', 'readwrite', s => { s.delete(k); });
export const exPut = e => tx('examples', 'readwrite', s => { s.put(e); });
export const exDel = id => tx('examples', 'readwrite', s => { s.delete(id); });
export const exAll = () => tx('examples', 'readonly', s => req(s.getAll()));
export const clearAll = async () => {
  await tx('examples', 'readwrite', s => { s.clear(); });
  await tx('kv', 'readwrite', s => { s.clear(); });
};
