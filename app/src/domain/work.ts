// Work trips and claims. A work purchase can mix things the company pays for with things you paid for
// yourself (cigarettes in a shop on a trip). The work part goes on the claim; your part stays in your own
// spending, limit and Insights. The purchase total never changes and nothing is counted twice.
import { merchantName } from './breakdown';
import { sectionOf, settle } from './claimSections';
import { vatNumberCell } from './vat';
import { format, money } from './money';
import { dayKey, MONTH_NAMES } from './month';
import { AppState, ClaimMeta, ClaimSection, Expense, LineItem, newId, Trip } from './types';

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

/** The other side: only the work part of each work purchase, shaped like ordinary spending so the Insights charts can show it. */
export function workOnly(expenses: Expense[]): Expense[] {
  const out: Expense[] = [];
  for (const e of expenses) {
    if (!e.isWork || workPence(e) === 0) continue;
    out.push({ ...e, isWork: false, amountPence: workPence(e), items: e.items.filter(isWorkLine).map((l) => ({ ...l, isWork: undefined })) });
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

// ---- Claims you collect for (stored as trips) ----

const isDated = (t: Trip) => t.dated !== false;

/** Claims still open today, the one started last first. A dated claim counts from its first day. */
export const openClaims = (state: AppState, now: Date): Trip[] => {
  const today = dayKey(now);
  return state.trips.filter((t) => t.to === null && (!isDated(t) || t.from <= today)).reverse();
};

/** Where new work spending goes: the claim you picked, else the newest open one. null means "Other work spending". */
export const activeTrip = (state: AppState, now: Date): Trip | null => {
  if (state.addTo === 'month') return null;
  const open = openClaims(state, now);
  return open.find((t) => t.id === state.addTo) ?? open[0] ?? null;
};

const inTrip = (t: Trip, day: string, today: string) => day >= t.from && day <= (t.to ?? today);

/** Starts a claim. With a start day (a trip), purchases already added from that day are put on it. Other open claims stay open. */
export function startTrip(state: AppState, name: string, from: string | null, now: Date, payer = ''): AppState {
  const today = dayKey(now);
  const trip: Trip = { id: newId(), name: name.trim() || 'Work claim', from: from === null || from > today ? today : from, to: null, dated: from !== null };
  if (payer.trim()) trip.payer = payer.trim();
  const next = { ...state, trips: [...state.trips, trip], addTo: trip.id };
  return trip.dated ? syncTrips(next, now, trip.id) : next;
}

/** Closes a claim: nothing new goes on it. */
export function endTrip(state: AppState, tripId: string, now: Date): AppState {
  return {
    ...state,
    addTo: state.addTo === tripId ? null : state.addTo,
    trips: state.trips.map((t) => (t.id === tripId && t.to === null ? { ...t, to: dayKey(now) < t.from ? t.from : dayKey(now) } : t)),
  };
}

/** Removes a claim; its purchases go back to being your own. */
export function deleteTrip(state: AppState, tripId: string): AppState {
  return {
    ...state,
    addTo: state.addTo === tripId ? null : state.addTo,
    trips: state.trips.filter((t) => t.id !== tripId),
    expenses: state.expenses.map((e) => (e.tripId === tripId ? { ...setPurchaseWork(e, false), tripId: undefined } : e)),
  };
}

/**
 * New spending goes to the side you're on. On Work it's a work purchase (on the trip, if one is going);
 * on Personal during a trip it's marked as yours so the trip never takes it. Run on every change with the
 * state before and after; purchases added automatically (regular bills) are left alone.
 */
export function placeNew(before: AppState, after: AppState, now: Date): AppState {
  const old = new Set(before.expenses.map((e) => e.id));
  const fresh = after.expenses.filter((e) => !old.has(e.id) && e.tripId === undefined && e.note !== 'Regular bill');
  if (!fresh.length) return after;
  const trip = activeTrip(after, now);
  const ids = new Set(fresh.map((e) => e.id));
  return {
    ...after,
    expenses: after.expenses.map((e) => {
      if (!ids.has(e.id)) return e;
      if (after.view === 'work') return { ...setPurchaseWork(e, true), tripId: trip && (!isDated(trip) || dayKey(new Date(e.occurredAt)) >= trip.from) ? trip.id : null };
      return openClaims(after, now).length ? { ...e, tripId: null } : e;
    }),
  };
}

/** The side the app opens on: Work while any claim is open, otherwise Personal. */
export const openingView = (state: AppState, now: Date): 'personal' | 'work' => (openClaims(state, now).length ? 'work' : 'personal');

/** A trip's purchases by day, newest day first, for the Work side. */
export function tripDays(state: AppState, tripId: string): { day: string; workPence: number; expenses: Expense[] }[] {
  const by = new Map<string, Expense[]>();
  for (const e of state.expenses) {
    if (e.tripId !== tripId) continue;
    const d = dayKey(new Date(e.occurredAt));
    by.set(d, [...(by.get(d) ?? []), e]);
  }
  return [...by.entries()].sort((a, b) => b[0].localeCompare(a[0]))
    .map(([day, list]) => ({ day, workPence: list.reduce((t, e) => t + workPence(e), 0), expenses: list.sort((a, b) => a.occurredAt.localeCompare(b.occurredAt)) }));
}

/**
 * Puts purchases made during a trip on it, as work. Runs after every change. Each purchase is placed
 * only once (tripId is set), so switching one back to personal sticks. Regular bills are never trip spends.
 */
export function syncTrips(state: AppState, now: Date, onlyId?: string): AppState {
  if (!state.trips?.length) return state;
  const today = dayKey(now);
  let changed = false;
  const expenses = state.expenses.map((e) => {
    if (e.tripId !== undefined || e.note === 'Regular bill') return e;
    const trip = state.trips.find((t) => (!onlyId || t.id === onlyId) && isDated(t) && inTrip(t, dayKey(new Date(e.occurredAt)), today));
    if (!trip) return e;
    changed = true;
    return { ...setPurchaseWork(e, true), tripId: trip.id };
  });
  return changed ? { ...state, expenses } : state;
}

// ---- Claims ----

export type ClaimLine = { expense: Expense; workPence: number; personalPence: number; workItems: LineItem[]; personalCount: number; section: ClaimSection };
export type Claim = {
  key: string;
  name: string;
  from: string;
  to: string;
  lines: ClaimLine[];
  totalPence: number;
  personalPence: number;
  ongoing: boolean;
  /** Who pays you back, if you said. */
  payer: string | null;
  /** false for a claim started without dates. */
  dated: boolean;
  sentAt: string | null;
  paidAt: string | null;
  /** Advance, budget codes, abroad, purpose, approval. */
  meta: ClaimMeta;
  /** After any advance: what's owed to you, or what you hand back. */
  owedPence: number;
  handBackPence: number;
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
      workItems: e.items.filter(isWorkLine), personalCount: e.items.filter((l) => !isWorkLine(l)).length, section: sectionOf(e),
    }));
    const status = state.claims?.[key] ?? {};
    const totalPence = lines.reduce((t, l) => t + l.workPence, 0);
    const owing = settle(totalPence, status.advancePence);
    out.push({
      key,
      name: trip ? trip.name : `Other work spending, ${MONTH_NAMES[Number(month.slice(5)) - 1]} ${month.slice(0, 4)}`,
      from: trip ? trip.from : days[0], to: trip ? trip.to ?? today : days[days.length - 1],
      lines, totalPence, personalPence: lines.reduce((t, l) => t + l.personalPence, 0),
      ongoing: !!trip && trip.to === null,
      payer: trip?.payer ?? null, dated: trip ? isDated(trip) : true,
      sentAt: status.sentAt ?? null, paidAt: status.paidAt ?? null,
      meta: status, owedPence: owing.owed, handBackPence: owing.handBack,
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
export const claimStatus = (c: Claim, now?: Date): string => {
  if (c.paidAt) return `✓ Paid back ${shortDay(c.paidAt.slice(0, 10))}`;
  if (c.sentAt) {
    const days = now ? Math.floor((now.getTime() - Date.parse(c.sentAt)) / DAY_MS) : null;
    return `Sent ${shortDay(c.sentAt.slice(0, 10))} · ${days === null ? 'waiting to be paid' : days < 1 ? 'waiting since today' : `waiting ${days} ${days === 1 ? 'day' : 'days'}`}`;
  }
  return c.ongoing ? 'Still open' : 'Ready to send';
};

/** Purchases on a claim with no receipt photo (mileage needs none). Finance teams most often send claims back for these. */
export const missingPhotos = (c: Claim): ClaimLine[] =>
  c.lines.filter((l) => l.expense.source !== 'mileage' && !l.expense.mileage && !(l.expense.photoCount ?? 0));

// ---- Work insights ----

export type WorkInsights = {
  totalPence: number;
  owedPence: number;
  paidBackPence: number;
  categories: { category: string; pence: number; share: number }[];
  shops: { name: string; pence: number; count: number }[];
  trips: { name: string; pence: number; key: string }[];
};

/** Work spending in a period, lighter than personal Insights: totals, categories, shops, trips, and what's still owed. */
export function workInsights(state: AppState, from: string, to: string, now: Date): WorkInsights {
  const inP = (e: Expense) => { const d = dayKey(new Date(e.occurredAt)); return d >= from && d <= to; };
  const work = state.expenses.filter((e) => e.isWork && workPence(e) !== 0 && inP(e));
  const paid = new Set(claimsList(state, now).filter((c) => c.paidAt).map((c) => c.key));
  const cats = new Map<string, number>(), shops = new Map<string, { pence: number; count: number }>(), trips = new Map<string, number>();
  let total = 0, paidBack = 0;
  for (const e of work) {
    const w = workPence(e);
    total += w;
    if (paid.has(claimKeyOf(e))) paidBack += w;
    const base = e.category ?? 'Other';
    const lines = e.items.filter(isWorkLine);
    const own = lines.filter((l) => l.category && l.category !== base);
    for (const l of own) cats.set(l.category!, (cats.get(l.category!) ?? 0) + l.pricePence);
    cats.set(base, (cats.get(base) ?? 0) + w - own.reduce((t, l) => t + l.pricePence, 0));
    const shop = merchantName(e);
    const row = shops.get(shop) ?? { pence: 0, count: 0 };
    shops.set(shop, { pence: row.pence + w, count: row.count + 1 });
    const key = claimKeyOf(e);
    if (key.startsWith('trip:')) trips.set(key, (trips.get(key) ?? 0) + w);
  }
  return {
    totalPence: total, paidBackPence: paidBack, owedPence: total - paidBack,
    categories: [...cats.entries()].filter(([, p]) => p !== 0).map(([category, pence]) => ({ category, pence, share: total > 0 ? pence / total : 0 })).sort((a, b) => b.pence - a.pence),
    shops: [...shops.entries()].map(([name, v]) => ({ name, ...v })).sort((a, b) => b.pence - a.pence),
    trips: [...trips.entries()].map(([key, pence]) => ({ key, pence, name: state.trips.find((t) => `trip:${t.id}` === key)?.name ?? 'Claim' })).sort((a, b) => b.pence - a.pence),
  };
}

// ---- The claim document ----

/** VAT in the claimed part of a purchase: the receipt's VAT shared by price (personal items keep their share). */
export const claimVat = (l: ClaimLine): number =>
  l.expense.vatPence && l.expense.amountPence > 0 ? Math.round((l.expense.vatPence * l.workPence) / l.expense.amountPence) : 0;
export const claimVatTotal = (c: Claim): number => c.lines.reduce((t, l) => t + claimVat(l), 0);

/**
 * Deletes a claim. Its purchases are kept and go back to your own spending. For "Other work spending",
 * that month's one-off work purchases go back to personal.
 */
export function deleteClaim(state: AppState, key: string): AppState {
  if (key.startsWith('trip:')) return { ...deleteTrip(state, key.slice(5)), claims: withoutKey(state.claims, key) };
  const month = key.slice(6);
  return {
    ...state,
    claims: withoutKey(state.claims, key),
    expenses: state.expenses.map((e) => (e.isWork && !e.tripId && dayKey(new Date(e.occurredAt)).startsWith(month) ? { ...setPurchaseWork(e, false), tripId: null } : e)),
  };
}
const withoutKey = <T,>(o: Record<string, T> | undefined, key: string): Record<string, T> => Object.fromEntries(Object.entries(o ?? {}).filter(([k]) => k !== key));

/** Where a claim is up to, as a short tag for the list. */
export function claimStage(c: Claim, now: Date): { label: string; tone: 'open' | 'ready' | 'sent' | 'paid' } {
  if (c.paidAt) return { label: 'Paid back', tone: 'paid' };
  if (c.sentAt) {
    const days = Math.floor((now.getTime() - Date.parse(c.sentAt)) / DAY_MS);
    return { label: days >= UNPAID_AFTER_DAYS ? `Sent ${days} days ago · waiting` : `Sent ${shortDay(c.sentAt.slice(0, 10))} · waiting`, tone: 'sent' };
  }
  if (c.ongoing) return { label: 'Open', tone: 'open' };
  return { label: 'Ready to send', tone: 'ready' };
}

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
    const what = l.workItems.length ? l.workItems.map((i) => `${i.quantity > 1 ? `${i.quantity} × ` : ''}${esc(i.product ?? i.name)}${i.offPence ? ` (${gbp(i.offPence)} off)` : ''}`).join(', ') : esc(e.category ?? 'Purchase');
    const note = (l.personalPence !== 0 ? `<div class="note">Receipt total ${gbp(e.amountPence)} · ${l.personalCount} personal ${l.personalCount === 1 ? 'item' : 'items'} (${gbp(l.personalPence)}) paid personally, not claimed</div>` : '')
      + (e.adjustments?.length ? `<div class="note">Prices include ${e.adjustments.map((a) => `${esc(a.name)} ${a.pence < 0 ? '−' : ''}${gbp(Math.abs(a.pence))}`).join(', ')}, shared across items</div>` : '')
      + (claimVat(l) ? `<div class="note">VAT included: ${gbp(claimVat(l))}</div>` : '');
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
${c.payer ? `<div class="meta"><b>Claim to: ${esc(c.payer)}</b></div>
` : ''}<div class="meta">${claimant ? `${esc(claimant)} · ` : ''}${c.dated ? `${niceDay(c.from)}${c.to !== c.from ? ` to ${niceDay(c.to)}` : ''} · ` : ''}${c.lines.length} ${c.lines.length === 1 ? 'purchase' : 'purchases'}</div>
<table><thead><tr><th>Date</th><th>Shop</th><th>What</th><th class="num">Claimed</th></tr></thead><tbody>${rows}
<tr class="total"><td colspan="3">Total to pay back</td><td class="num">${gbp(c.totalPence)}</td></tr>${claimVatTotal(c) ? `
<tr><td colspan="3">of which VAT (from the receipts)</td><td class="num">${gbp(claimVatTotal(c))}</td></tr>` : ''}</tbody></table>
${c.personalPence ? `<p class="note">Personal items on these receipts (${gbp(c.personalPence)}) were paid personally and are not claimed.</p>` : ''}
${evidence ? `<h2>Receipts</h2>${evidence}` : ''}${missing ? `<p class="note">${missing} ${missing === 1 ? 'purchase has' : 'purchases have'} no receipt photo (for example a card tap).</p>` : ''}
</body></html>`;
}

/** The same claim as a spreadsheet (CSV) for finance. */
export function claimCsv(c: Claim): string {
  const cell = (v: string) => (/[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const head = 'Date,Shop,Category,What,Claimed (£),VAT in claimed (£),Supplier VAT no.,Receipt total (£),Paid personally (£)';
  const rows = c.lines.map((l) => [dayKey(new Date(l.expense.occurredAt)), merchantName(l.expense), l.expense.category ?? '',
    l.workItems.map((i) => i.product ?? i.name).join('; '), (l.workPence / 100).toFixed(2), l.expense.vatPence ? (claimVat(l) / 100).toFixed(2) : '', vatNumberCell(l.expense),
    (l.expense.amountPence / 100).toFixed(2), (l.personalPence / 100).toFixed(2)].map(cell).join(','));
  return [head, ...rows, ['', '', '', 'Total', (c.totalPence / 100).toFixed(2), claimVatTotal(c) ? (claimVatTotal(c) / 100).toFixed(2) : '', '', '', ''].join(',')].join('\n');
}

/** The 10pm phone reminder: on a work trip day it asks about the trip and opens the Work side. */
export function eveningReminder(state: AppState, at: Date): { title: string; body: string; url: string } {
  const day = dayKey(at);
  const trip = state.trips.find((t) => isDated(t) && t.from <= day && (t.to === null || t.to >= day));
  if (trip) return { title: "Check today's trip spends", body: `${trip.name}: mark anything that's yours, add what's missing.`, url: '/?side=work' };
  return { title: 'Did you forget anything today?', body: 'TfL, a quick bite, a bill… add it in two taps.', url: '/' };
}

/**
 * Moves one item of a purchase to work. A personal purchase becomes a work one with only this item claimed
 * (the rest stay yours), on the newest open claim if there is one.
 */
export function moveItemToWork(state: AppState, expenseId: string, itemId: string, now: Date): AppState {
  const claim = openClaims(state, now)[0]?.id ?? null;
  return {
    ...state,
    expenses: state.expenses.map((e) => {
      if (e.id !== expenseId) return e;
      if (e.isWork) return { ...e, items: e.items.map((l) => (l.id === itemId ? { ...l, isWork: undefined } : l)) };
      return { ...e, isWork: true, tripId: e.tripId ?? claim, items: e.items.map((l) => ({ ...l, isWork: l.id === itemId ? undefined : false })) };
    }),
  };
}

/** Moves one item back to your own spending. When nothing on the purchase is work any more, the whole purchase is personal again. */
export function moveItemToPersonal(state: AppState, expenseId: string, itemId: string): AppState {
  return {
    ...state,
    expenses: state.expenses.map((e) => {
      if (e.id !== expenseId) return e;
      const items = e.items.map((l) => (l.id === itemId ? { ...l, isWork: false } : l));
      return items.some(isWorkLine) ? { ...e, items } : { ...setPurchaseWork(e, false), tripId: null };
    }),
  };
}

/** The email that goes with a claim: subject and a short plain-text body. Personal items are never named. */
export function claimEmail(c: Claim, claimant: string | null): { subject: string; body: string } {
  const dates = c.dated ? ` (${niceDay(c.from)}${c.to !== c.from ? ` to ${niceDay(c.to)}` : ''})` : '';
  const lines = c.lines.map((l) => `- ${niceDay(dayKey(new Date(l.expense.occurredAt)))}, ${merchantName(l.expense)}: ${gbp(l.workPence)}`);
  const vat = claimVatTotal(c);
  return {
    subject: `Expense claim: ${c.name}, ${gbp(c.totalPence)}`,
    body: [
      'Hello,',
      '',
      `Please find attached my expense claim for ${c.name}${dates}${c.payer ? `, for ${c.payer}` : ''}.`,
      '',
      ...lines,
      '',
      `Total to pay back: ${gbp(c.totalPence)}${vat ? ` (including VAT of ${gbp(vat)})` : ''}`,
      c.personalPence ? 'Personal items on these receipts were paid by me and are not claimed.' : '',
      'Receipts are attached.',
      '',
      'Thank you,',
      claimant ?? '',
    ].filter((l, i, all) => !(l === '' && all[i - 1] === '')).join('\n').trim(),
  };
}
