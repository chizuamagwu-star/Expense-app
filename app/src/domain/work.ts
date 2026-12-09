// Work trips and claims. A work purchase can mix things the company pays for with things you paid for
// yourself (cigarettes in a shop on a trip). The work part goes on the claim; your part stays in your own
// spending, limit and Insights. The purchase total never changes and nothing is counted twice.
import { merchantName } from './breakdown';
import { format, money } from './money';
import { dayKey, MONTH_NAMES, shiftDay } from './month';
import { AppState, Expense, LineItem, newId, Trip } from './types';

const DAY_MS = 86_400_000;
export const UNPAID_AFTER_DAYS = 14;

/** Things companies usually won't pay for. These start as "Mine" on a work purchase; you can switch any back. */
const USUALLY_PERSONAL = /\b(cigarettes?|cigs?|tobacco|rolling|vapes?|e-?liquid|beer|lager|ale|cider|wine|prosecco|champagne|vodka|gin|whisky|whiskey|rum|tequila|brandy|spirits?|alcohol)\b/i;
export const usuallyPersonal = (name: string) => USUALLY_PERSONAL.test(name);

const isWorkLine = (l: LineItem) => l.isWork !== false;

/** The part of a purchase you paid for yourself. All of it if the purchase isn't work. */
export function personalPence(e: Expense): number {
  if (!e.isWork) return e.amountPence;
  return e.items.filter((l) => !isWorkLine(l)).reduce((t, l) => t + l.pricePence, 0);
}

/** The part of a purchase that goes on the claim. */
export const workPence = (e: Expense): number => (e.isWork ? e.amountPence - personalPence(e) : 0);

/**
 * Spending as your own money sees it: personal purchases as they are, and only the "Mine" lines of a work
 * purchase. Use this wherever work is left out (limit, Insights, calendar totals, grocery list, shared prices).
 */
export function personalOnly(expenses: Expense[]): Expense[] {
  const out: Expense[] = [];
  for (const e of expenses) {
    if (!e.isWork) { out.push(e); continue; }
    const mine = e.items.filter((l) => !isWorkLine(l));
    if (!mine.length) continue;
    out.push({ ...e, isWork: false, amountPence: mine.reduce((t, l) => t + l.pricePence, 0), items: mine.map((l) => ({ ...l, isWork: undefined })) });
  }
  return out;
}

/** Makes a purchase work (lines like cigarettes start as "Mine") or personal again. */
export function setPurchaseWork(e: Expense, work: boolean): Expense {
  if (!work) return { ...e, isWork: false, items: e.items.map((l) => ({ ...l, isWork: undefined })) };
  return { ...e, isWork: true, items: e.items.map((l) => ({ ...l, isWork: usuallyPersonal(l.product ?? l.name) ? false : undefined })) };
}

/** Switches one receipt line between Work and Mine. */
export function setLineWork(state: AppState, expenseId: string, itemId: string, work: boolean): AppState {
  return { ...state, expenses: state.expenses.map((e) => (e.id !== expenseId ? e : { ...e, items: e.items.map((l) => (l.id === itemId ? { ...l, isWork: work ? undefined : false } : l)) })) };
}

/** "Everything except…": every line back to Work, so you only tap the ones that were yours. */
export function allLinesWork(state: AppState, expenseId: string): AppState {
  return { ...state, expenses: state.expenses.map((e) => (e.id !== expenseId ? e : { ...e, items: e.items.map((l) => ({ ...l, isWork: undefined })) })) };
}

// ---- Trips ----

export const activeTrip = (state: AppState, now: Date): Trip | null => {
  const today = dayKey(now);
  return state.trips.find((t) => t.from <= today && (t.to === null || t.to >= today)) ?? null;
};

const inTrip = (t: Trip, day: string, today: string) => day >= t.from && day <= (t.to ?? today);

export function startTrip(state: AppState, name: string, from: string, now: Date): AppState {
  const today = dayKey(now);
  const trip: Trip = { id: newId(), name: name.trim() || 'Work trip', from: from > today ? today : from, to: null };
  // Only one trip runs at a time: one still open ends the day before this one starts.
  const closeAt = (t: Trip) => (shiftDay(trip.from, -1) < t.from ? t.from : shiftDay(trip.from, -1));
  const trips = state.trips.map((t) => (t.to === null ? { ...t, to: closeAt(t) } : t));
  return syncTrips({ ...state, trips: [...trips, trip] }, now);
}

export function endTrip(state: AppState, tripId: string, now: Date): AppState {
  return { ...state, trips: state.trips.map((t) => (t.id === tripId && t.to === null ? { ...t, to: dayKey(now) < t.from ? t.from : dayKey(now) } : t)) };
}

/** Removes a trip; its purchases go back to being your own. */
export function deleteTrip(state: AppState, tripId: string): AppState {
  return {
    ...state,
    trips: state.trips.filter((t) => t.id !== tripId),
    expenses: state.expenses.map((e) => (e.tripId === tripId ? { ...setPurchaseWork(e, false), tripId: undefined } : e)),
  };
}

/**
 * Puts new purchases made during a trip on it, as work. Runs after every change. Each purchase is placed
 * only once (tripId is set), so switching one back to personal sticks. Regular bills are never trip spends.
 */
export function syncTrips(state: AppState, now: Date): AppState {
  if (!state.trips?.length) return state;
  const today = dayKey(now);
  let changed = false;
  const expenses = state.expenses.map((e) => {
    if (e.tripId !== undefined || e.note === 'Regular bill') return e;
    const trip = state.trips.find((t) => inTrip(t, dayKey(new Date(e.occurredAt)), today));
    if (!trip) return e;
    changed = true;
    return { ...setPurchaseWork(e, true), tripId: trip.id };
  });
  return changed ? { ...state, expenses } : state;
}

// ---- Claims ----

export type ClaimLine = { expense: Expense; workPence: number; personalPence: number; workItems: LineItem[]; personalCount: number };
export type Claim = {
  key: string;
  name: string;
  from: string;
  to: string;
  lines: ClaimLine[];
  totalPence: number;
  personalPence: number;
  ongoing: boolean;
  sentAt: string | null;
  paidAt: string | null;
};

const claimKeyOf = (e: Expense) => (e.tripId ? `trip:${e.tripId}` : `month:${dayKey(new Date(e.occurredAt)).slice(0, 7)}`);

/** Every claim: one per trip, and one per month for one-off work spends. Newest first. */
export function claimsList(state: AppState, now: Date): Claim[] {
  const groups = new Map<string, Expense[]>();
  for (const e of state.expenses) {
    if (!e.isWork || workPence(e) === 0) continue;
    const key = claimKeyOf(e);
    groups.set(key, [...(groups.get(key) ?? []), e]);
  }
  for (const t of state.trips) if (!groups.has(`trip:${t.id}`)) groups.set(`trip:${t.id}`, []);
  const today = dayKey(now);
  const out: Claim[] = [];
  for (const [key, list] of groups) {
    const trip = key.startsWith('trip:') ? state.trips.find((t) => `trip:${t.id}` === key) : null;
    if (key.startsWith('trip:') && !trip) continue;
    const days = list.map((e) => dayKey(new Date(e.occurredAt))).sort();
    const month = key.slice(6);
    const lines = list.sort((a, b) => a.occurredAt.localeCompare(b.occurredAt)).map((e) => ({
      expense: e, workPence: workPence(e), personalPence: personalPence(e),
      workItems: e.items.filter(isWorkLine), personalCount: e.items.filter((l) => !isWorkLine(l)).length,
    }));
    const status = state.claims?.[key] ?? {};
    out.push({
      key,
      name: trip ? trip.name : `Work spends, ${MONTH_NAMES[Number(month.slice(5)) - 1]} ${month.slice(0, 4)}`,
      from: trip ? trip.from : days[0], to: trip ? trip.to ?? today : days[days.length - 1],
      lines, totalPence: lines.reduce((t, l) => t + l.workPence, 0), personalPence: lines.reduce((t, l) => t + l.personalPence, 0),
      ongoing: !!trip && trip.to === null,
      sentAt: status.sentAt ?? null, paidAt: status.paidAt ?? null,
    });
  }
  return out.sort((a, b) => b.to.localeCompare(a.to) || b.from.localeCompare(a.from));
}

export const markSent = (state: AppState, key: string, now: Date): AppState =>
  ({ ...state, claims: { ...state.claims, [key]: { ...state.claims?.[key], sentAt: state.claims?.[key]?.sentAt ?? now.toISOString() } } });
export const markPaid = (state: AppState, key: string, paid: boolean, now: Date): AppState =>
  ({ ...state, claims: { ...state.claims, [key]: { ...state.claims?.[key], paidAt: paid ? now.toISOString() : undefined } } });

/** Claims sent at least two weeks ago and still not paid back. */
export const unpaidClaims = (state: AppState, now: Date): Claim[] =>
  claimsList(state, now).filter((c) => c.sentAt && !c.paidAt && c.totalPence > 0 && now.getTime() - Date.parse(c.sentAt) >= UNPAID_AFTER_DAYS * DAY_MS);

/** Work purchases on a trip day, for the evening "Anything here that was yours?" check. */
export function tripSpendsOn(state: AppState, day: string): Expense[] {
  return state.expenses.filter((e) => e.tripId && e.tripId !== null && dayKey(new Date(e.occurredAt)) === day && state.trips.some((t) => t.id === e.tripId));
}

const shortDay = (day: string) => { const d = new Date(`${day}T12:00:00Z`); return `${d.getUTCDate()} ${MONTH_NAMES[d.getUTCMonth()].slice(0, 3)}`; };

/** Where a claim is up to, in a few words. */
export const claimStatus = (c: Claim): string =>
  c.paidAt ? `✓ Paid back ${shortDay(c.paidAt.slice(0, 10))}` : c.sentAt ? `Sent ${shortDay(c.sentAt.slice(0, 10))} · waiting to be paid` : c.ongoing ? 'Trip still going' : 'Ready to send';

// ---- The claim document ----

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const gbp = (p: number) => format(money(p));
const niceDay = (day: string) => { const d = new Date(`${day}T12:00:00Z`); return `${d.getUTCDate()} ${MONTH_NAMES[d.getUTCMonth()].slice(0, 3)} ${d.getUTCFullYear()}`; };

/**
 * The claim as a printable page (saved as PDF from the print screen). Only the claimed items are listed;
 * personal items are counted, never named. Receipt photos follow as evidence.
 */
export function claimHtml(c: Claim, photos: Record<string, string[]>, claimant: string | null): string {
  const rows = c.lines.map((l) => {
    const e = l.expense;
    const what = l.workItems.length ? l.workItems.map((i) => `${i.quantity > 1 ? `${i.quantity} × ` : ''}${esc(i.product ?? i.name)}`).join(', ') : esc(e.category ?? 'Purchase');
    const note = l.personalPence !== 0 ? `<div class="note">Receipt total ${gbp(e.amountPence)} · ${l.personalCount} personal ${l.personalCount === 1 ? 'item' : 'items'} (${gbp(l.personalPence)}) paid personally, not claimed</div>` : '';
    return `<tr><td>${niceDay(dayKey(new Date(e.occurredAt)))}</td><td>${esc(merchantName(e))}</td><td>${what}${note}</td><td class="num">${gbp(l.workPence)}</td></tr>`;
  }).join('');
  const evidence = c.lines.flatMap((l) => (photos[l.expense.id] ?? []).map((src, n) =>
    `<figure><img src="${esc(src)}" alt="Receipt"><figcaption>${esc(merchantName(l.expense))} · ${niceDay(dayKey(new Date(l.expense.occurredAt)))}${n ? ` (part ${n + 1})` : ''} · claimed ${gbp(l.workPence)} of ${gbp(l.expense.amountPence)}</figcaption></figure>`)).join('');
  const missing = c.lines.filter((l) => !(photos[l.expense.id] ?? []).length).length;
  return `<!DOCTYPE html><html lang="en-GB"><head><meta charset="utf-8"><title>${esc(c.name)}: expense claim</title>
<style>body{font-family:-apple-system,Segoe UI,Roboto,sans-serif;color:#1d1d1f;margin:32px;font-size:14px}h1{font-size:22px;margin:0 0 4px}
.meta{color:#666;margin-bottom:20px}table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:8px 6px;border-bottom:1px solid #ddd;vertical-align:top}
th{font-size:12px;color:#666;text-transform:uppercase}.num{text-align:right;white-space:nowrap}.note{color:#666;font-size:12px;margin-top:3px}
.total td{font-weight:700;font-size:16px;border-bottom:none}figure{margin:24px 0;page-break-inside:avoid}img{max-width:100%;max-height:900px;border:1px solid #ddd}
figcaption{color:#666;font-size:12px;margin-top:4px}h2{font-size:16px;margin-top:32px;page-break-before:always}</style></head><body>
<h1>Expense claim: ${esc(c.name)}</h1>
<div class="meta">${claimant ? `${esc(claimant)} · ` : ''}${niceDay(c.from)}${c.to !== c.from ? ` to ${niceDay(c.to)}` : ''} · ${c.lines.length} ${c.lines.length === 1 ? 'purchase' : 'purchases'}</div>
<table><thead><tr><th>Date</th><th>Shop</th><th>What</th><th class="num">Claimed</th></tr></thead><tbody>${rows}
<tr class="total"><td colspan="3">Total to pay back</td><td class="num">${gbp(c.totalPence)}</td></tr></tbody></table>
${c.personalPence ? `<p class="note">Personal items on these receipts (${gbp(c.personalPence)}) were paid personally and are not claimed.</p>` : ''}
${evidence ? `<h2>Receipts</h2>${evidence}` : ''}${missing ? `<p class="note">${missing} ${missing === 1 ? 'purchase has' : 'purchases have'} no receipt photo (for example a card tap).</p>` : ''}
</body></html>`;
}

/** The same claim as a spreadsheet (CSV) for finance. */
export function claimCsv(c: Claim): string {
  const cell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const head = 'Date,Shop,Category,What,Claimed (£),Receipt total (£),Paid personally (£)';
  const rows = c.lines.map((l) => [dayKey(new Date(l.expense.occurredAt)), merchantName(l.expense), l.expense.category ?? '',
    l.workItems.map((i) => i.product ?? i.name).join('; '), (l.workPence / 100).toFixed(2), (l.expense.amountPence / 100).toFixed(2), (l.personalPence / 100).toFixed(2)].map(cell).join(','));
  return [head, ...rows, ['', '', '', 'Total', (c.totalPence / 100).toFixed(2), '', ''].join(',')].join('\n');
}
