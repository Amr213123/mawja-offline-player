/* db.js — طبقة التخزين (IndexedDB)
   البيانات الوصفية (metadata) محفوظة في مخزن منفصل عن الملفات (blobs)
   حتى لا تضيع بيانات المكتبة لو فشل حفظ ملف بسبب امتلاء المساحة. */

const DB_NAME = 'mawja-db';
const DB_VERSION = 1;

let dbPromise = null;

export function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('tracks')) {
        const s = db.createObjectStore('tracks', { keyPath: 'id' });
        s.createIndex('folderId', 'folderId');
        s.createIndex('addedAt', 'addedAt');
        s.createIndex('name', 'name');
      }
      if (!db.objectStoreNames.contains('blobs')) {
        db.createObjectStore('blobs', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('folders')) {
        const s = db.createObjectStore('folders', { keyPath: 'id' });
        s.createIndex('parentId', 'parentId');
      }
      if (!db.objectStoreNames.contains('playlists')) {
        db.createObjectStore('playlists', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('settings')) {
        db.createObjectStore('settings', { keyPath: 'key' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(new Error('db-blocked'));
  });
  return dbPromise;
}

function req2p(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function store(name, mode = 'readonly') {
  const db = await openDB();
  return db.transaction(name, mode).objectStore(name);
}

export async function getAll(name) {
  return req2p((await store(name)).getAll());
}

export async function get(name, key) {
  return req2p((await store(name)).get(key));
}

export async function put(name, value) {
  return req2p((await store(name, 'readwrite')).put(value));
}

export async function del(name, key) {
  return req2p((await store(name, 'readwrite')).delete(key));
}

export async function clearStore(name) {
  return req2p((await store(name, 'readwrite')).clear());
}

/* ---------- tracks ---------- */

export const tracks = {
  all: () => getAll('tracks'),
  get: (id) => get('tracks', id),
  save: (t) => put('tracks', t),
  remove: (id) => del('tracks', id),
};

/* ---------- blobs ---------- */

export const blobs = {
  get: (id) => get('blobs', id),
  save: (id, blob) => put('blobs', { id, blob }),
  remove: (id) => del('blobs', id),
  clear: () => clearStore('blobs'),
};

/* ---------- folders ---------- */

export const folders = {
  all: () => getAll('folders'),
  save: (f) => put('folders', f),
  remove: (id) => del('folders', id),
};

/* ---------- playlists ---------- */

export const playlists = {
  all: () => getAll('playlists'),
  save: (p) => put('playlists', p),
  remove: (id) => del('playlists', id),
};

/* ---------- settings ---------- */

export const settings = {
  all: async () => {
    const rows = await getAll('settings');
    const obj = {};
    for (const r of rows) obj[r.key] = r.value;
    return obj;
  },
  get: async (key, fallback = null) => {
    const row = await get('settings', key);
    return row ? row.value : fallback;
  },
  set: (key, value) => put('settings', { key, value }),
};

/* ---------- helpers ---------- */

export function newId(prefix = 'id') {
  const rnd = crypto.getRandomValues(new Uint8Array(8));
  let s = '';
  for (const b of rnd) s += b.toString(16).padStart(2, '0');
  return `${prefix}_${Date.now().toString(36)}_${s}`;
}

export async function wipeAll() {
  await Promise.all([
    clearStore('tracks'),
    clearStore('blobs'),
    clearStore('folders'),
    clearStore('playlists'),
  ]);
}
