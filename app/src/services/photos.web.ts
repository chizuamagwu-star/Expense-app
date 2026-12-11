// Receipt photos for work claims, kept in this browser only (IndexedDB, which has room for photos). Never uploaded.
const DB = 'expense-app-photos';
const STORE = 'receipts';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function run<T>(mode: IDBTransactionMode, op: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const req = op(db.transaction(STORE, mode).objectStore(STORE));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function savePhotos(expenseId: string, dataUrls: string[]): Promise<void> {
  if (!dataUrls.length) return;
  try { await run('readwrite', (s) => s.put(dataUrls, expenseId)); } catch { /* storage full or blocked */ }
}

export async function addPhoto(expenseId: string, dataUrl: string): Promise<number> {
  const all = [...((await getPhotos([expenseId]))[expenseId] ?? []), dataUrl];
  await run('readwrite', (s) => s.put(all, expenseId));
  return all.length;
}

export async function getPhotos(ids: string[]): Promise<Record<string, string[]>> {
  const out: Record<string, string[]> = {};
  if (typeof indexedDB === 'undefined') return out;
  for (const id of ids) {
    try { const v = await run<string[] | undefined>('readonly', (s) => s.get(id)); if (v?.length) out[id] = v; } catch { /* missing */ }
  }
  return out;
}

export async function deletePhotos(expenseId: string): Promise<void> {
  try { await run('readwrite', (s) => s.delete(expenseId)); } catch { /* already gone */ }
}

/** Every stored photo and claim form, for moving to the app's new web address. */
export async function allPhotos(): Promise<Record<string, string[]>> {
  if (typeof indexedDB === 'undefined') return {};
  try {
    const keys = await run<IDBValidKey[]>('readonly', (s) => s.getAllKeys());
    const values = await run<string[][]>('readonly', (s) => s.getAll());
    return Object.fromEntries(keys.map((k, i) => [String(k), values[i]]));
  } catch { return {}; }
}

export async function putAllPhotos(all: Record<string, string[]>): Promise<void> {
  for (const [k, v] of Object.entries(all)) if (Array.isArray(v) && v.length) await savePhotos(k, v);
}
