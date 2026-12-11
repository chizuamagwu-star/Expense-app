// Receipt photos for work claims, kept on the phone only (a SQLite key-value table). Never uploaded.
import Storage from 'expo-sqlite/kv-store';

const key = (id: string) => `receipt-photo/${id}`;

export async function savePhotos(expenseId: string, dataUrls: string[]): Promise<void> {
  if (!dataUrls.length) return;
  await Storage.setItem(key(expenseId), JSON.stringify(dataUrls));
}

export async function addPhoto(expenseId: string, dataUrl: string): Promise<number> {
  const all = [...(await getPhotos([expenseId]))[expenseId] ?? [], dataUrl];
  await Storage.setItem(key(expenseId), JSON.stringify(all));
  return all.length;
}

export async function getPhotos(ids: string[]): Promise<Record<string, string[]>> {
  const out: Record<string, string[]> = {};
  for (const id of ids) {
    try { const raw = await Storage.getItem(key(id)); if (raw) out[id] = JSON.parse(raw); } catch { /* missing */ }
  }
  return out;
}

export async function deletePhotos(expenseId: string): Promise<void> {
  try { await Storage.removeItem(key(expenseId)); } catch { /* already gone */ }
}

export async function allPhotos(): Promise<Record<string, string[]>> { return {}; }
export async function putAllPhotos(_all: Record<string, string[]>): Promise<void> { /* website only */ }
