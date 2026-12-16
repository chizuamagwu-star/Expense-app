import * as Crypto from 'expo-crypto';
import { monthOf, previousMonth } from '@/domain/month';
import { PhotoKind, PhotoReading, readingFromServer } from '@/domain/photoReading';
import { sharedMonth, sharedPrices, submissionKeyFor } from '@/domain/sharing';
import { getState, update } from '@/state/store';
import { server, serverConfigured } from './config';

const headers = () => ({ apikey: server.key, Authorization: `Bearer ${server.key}`, 'Content-Type': 'application/json' });

export async function rpc(name: string, args: Record<string, unknown>): Promise<unknown> {
  const res = await fetch(`${server.url}/rest/v1/rpc/${name}`, { method: 'POST', headers: headers(), body: JSON.stringify(args) });
  if (!res.ok) throw new Error(`server ${res.status}`);
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

export type ReadResult = { ok: true; reading: PhotoReading } | { ok: false; reason: 'notConnected' | 'dailyLimit' | 'failed' };

/** Sends a photo to be read. The photo isn't kept on the server. */
export async function readPhoto(base64: string, mediaType: string, kind: PhotoKind): Promise<ReadResult> {
  if (!serverConfigured()) return { ok: false, reason: 'notConnected' };
  try {
    const res = await fetch(`${server.url}/functions/v1/read-photo`, {
      method: 'POST', headers: headers(), body: JSON.stringify({ image_base64: base64, media_type: mediaType, kind }),
    });
    if (res.status === 429) return { ok: false, reason: 'dailyLimit' };
    if (!res.ok) return { ok: false, reason: 'failed' };
    const reading = readingFromServer(await res.json());
    return reading ? { ok: true, reading } : { ok: false, reason: 'failed' };
  } catch {
    return { ok: false, reason: 'failed' };
  }
}

/**
 * Sends this month's and last month's rounded totals, if sharing is on. Quietly does nothing when
 * offline or not connected; it runs again next time the app opens.
 */
export async function syncSharedTotals(now = new Date()): Promise<void> {
  if (!serverConfigured()) return;
  for (const month of [previousMonth(monthOf(now)), monthOf(now)]) {
    const payload = sharedMonth(getState(), month);
    if (!payload) continue;
    let key = '';
    update((s) => { const r = submissionKeyFor(s, month, () => Crypto.randomUUID()); key = r.key; return r.state; });
    try {
      await rpc('submit_month', { p_key: key, p_month: payload.month, p_city: payload.city, p_student_type: payload.studentType, p_totals: payload.totals });
    } catch {
      return;
    }
  }
}

/** Sends item prices from the last two weeks' receipts, if sharing is on. Same quiet behaviour as the totals. */
export async function syncSharedPrices(now = new Date()): Promise<void> {
  if (!serverConfigured()) return;
  for (const week of sharedPrices(getState(), now)) {
    const month = monthOf(new Date(`${week.week}T12:00:00`));
    let key = '';
    update((s) => { const r = submissionKeyFor(s, month, () => Crypto.randomUUID()); key = r.key; return r.state; });
    try {
      await rpc('submit_prices', { p_key: key, p_week: week.week, p_area: week.area, p_items: week.items });
    } catch {
      return;
    }
  }
}
