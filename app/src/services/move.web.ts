// Website: moving to the new address. The old page opens the new one and passes your data across with
// postMessage (browser to browser, nothing uploaded). If the browser won't open it (some Home Screen apps),
// a moving file does the same job.
import { isOldHost, isOldOrigin, MovePackage, NEW_HOME } from '@/domain/move';
import { allPhotos } from './photos';
import { turnOffReminder } from './reminders';

const KEY = 'expense-app/state/v1';
const MOVED = 'expense-app/moved-at';
export const onOldAddress = () => typeof location !== 'undefined' && isOldHost(location.host);
export const alreadyMoved = () => { try { return !!localStorage.getItem(MOVED); } catch { return false; } };
export const savedRaw = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
export const goToNewHome = () => location.replace(NEW_HOME + location.pathname + location.search);

async function pack(): Promise<MovePackage> {
  return { kind: 'expense-app-move', version: 1, state: savedRaw() ?? '', photos: await allPhotos(), at: new Date().toISOString() };
}

async function finish() {
  try { localStorage.setItem(MOVED, new Date().toISOString()); } catch { /* fine */ }
  try { await turnOffReminder(); } catch { /* reminders are turned on again at the new address */ }
}

/** Old address: open the new one and hand the data over. */
export function sendToNewHome(): Promise<'moved' | 'blocked' | 'timeout'> {
  const w = window.open(`${NEW_HOME}/move`, '_blank');
  if (!w) return Promise.resolve('blocked');
  return new Promise((resolve) => {
    let sent = false;
    const stop = (r: 'moved' | 'timeout') => { window.removeEventListener('message', onMsg); clearTimeout(timer); resolve(r); };
    const onMsg = async (e: MessageEvent) => {
      if (e.origin !== NEW_HOME || e.source !== w) return;
      if (e.data?.type === 'ready' && !sent) { sent = true; w.postMessage({ type: 'data', pack: await pack() }, NEW_HOME); }
      if (e.data?.type === 'saved') { await finish(); stop('moved'); }
    };
    window.addEventListener('message', onMsg);
    const timer = setTimeout(() => stop('timeout'), 60000);
  });
}

/** Old address: download the moving file instead. */
export async function saveMovingFile(): Promise<void> {
  const blob = new Blob([JSON.stringify(await pack())], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = 'my-spending-moving-file.json'; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
  await finish();
}

/** New address: wait for the old page to send the data. Calls back once with the package. */
export function receiveFromOldHome(onPack: (p: unknown, reply: () => void) => void): () => void {
  const opener = window.opener as Window | null;
  const onMsg = (e: MessageEvent) => {
    if (!isOldOrigin(e.origin) || e.source !== opener || e.data?.type !== 'data') return;
    onPack(e.data.pack, () => opener?.postMessage({ type: 'saved' }, e.origin));
  };
  window.addEventListener('message', onMsg);
  // 'ready' carries nothing; the data itself only ever goes to the new address (see sendToNewHome).
  opener?.postMessage({ type: 'ready' }, '*');
  return () => window.removeEventListener('message', onMsg);
}
export const openedByOldHome = () => typeof window !== 'undefined' && !!window.opener;

/** New address: read a moving file. */
export function pickMovingFile(): Promise<unknown> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = 'application/json,.json';
    input.onchange = () => {
      const f = input.files?.[0];
      if (!f) { resolve(null); return; }
      f.text().then((t) => { try { resolve(JSON.parse(t)); } catch { resolve(null); } }, () => resolve(null));
    };
    input.click();
  });
}
