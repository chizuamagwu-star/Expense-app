import { allocations, merchantName } from './breakdown';
import { daysInMonth, dayKey, MONTH_NAMES, shiftDay } from './month';
import { Category, Expense, OTHER } from './types';
import { personalOnly } from './work';

/** A period to look back over, London days, both ends included. */
export type PeriodKind = 'week' | 'month' | 'quarter' | 'year' | 'custom';
export type Period = { kind: PeriodKind; from: string; to: string };

const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;
const parts = (day: string) => ({ y: Number(day.slice(0, 4)), m: Number(day.slice(5, 7)), d: Number(day.slice(8, 10)) });
const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000) + 1;

/** The week (Monday to Sunday), month, 3 months (ending this month) or year that holds a day. */
export function periodFor(kind: Exclude<PeriodKind, 'custom'>, day: string): Period {
  const { y, m } = parts(day);
  if (kind === 'week') {
    const weekday = (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7; // Monday = 0
    const from = shiftDay(day, -weekday);
    return { kind, from, to: shiftDay(from, 6) };
  }
  if (kind === 'month') return { kind, from: ymd(y, m, 1), to: ymd(y, m, daysInMonth({ year: y, month: m })) };
  if (kind === 'quarter') {
    const startM = m - 2 < 1 ? m + 10 : m - 2;
    const startY = m - 2 < 1 ? y - 1 : y;
    return { kind, from: ymd(startY, startM, 1), to: ymd(y, m, daysInMonth({ year: y, month: m })) };
  }
  return { kind, from: ymd(y, 1, 1), to: ymd(y, 12, 31) };
}

export function customPeriod(a: string, b: string): Period {
  return a <= b ? { kind: 'custom', from: a, to: b } : { kind: 'custom', from: b, to: a };
}

/** The period n steps before (negative) or after (positive). A custom range moves by its own length. */
export function shiftPeriod(p: Period, n: number): Period {
  if (p.kind === 'custom') {
    const len = daysBetween(p.from, p.to);
    return { kind: 'custom', from: shiftDay(p.from, n * len), to: shiftDay(p.to, n * len) };
  }
  if (p.kind === 'week') return periodFor('week', shiftDay(p.from, 7 * n));
  const step = p.kind === 'month' ? 1 : p.kind === 'quarter' ? 3 : 12;
  const { y, m } = parts(p.to);
  const total = y * 12 + (m - 1) + n * step;
  return periodFor(p.kind, ymd(Math.floor(total / 12), (total % 12) + 1, 1));
}

/** "1 – 7 December", "December 2026", "October – December 2026", "2026", "2 Nov – 6 Dec 2026". */
export function periodLabel(p: Period): string {
  const a = parts(p.from), b = parts(p.to);
  const mon = (m: number) => MONTH_NAMES[m - 1];
  if (p.kind === 'month') return `${mon(a.m)} ${a.y}`;
  if (p.kind === 'year') return `${a.y}`;
  if (p.kind === 'quarter') return `${mon(a.m)}${a.y !== b.y ? ` ${a.y}` : ''} – ${mon(b.m)} ${b.y}`;
  if (p.from === p.to) return `${a.d} ${mon(a.m)} ${a.y}`;
  if (a.y === b.y && a.m === b.m) return `${a.d} – ${b.d} ${mon(b.m)}`;
  const short = (m: number) => mon(m).slice(0, 3);
  return `${a.d} ${short(a.m)}${a.y !== b.y ? ` ${a.y}` : ''} – ${b.d} ${short(b.m)} ${b.y}`;
}

const inPeriod = (e: Expense, p: Period) => { const d = dayKey(new Date(e.occurredAt)); return d >= p.from && d <= p.to; };

export type ItemTotal = { key: string; name: string; count: number; pence: number };
export type ShopTotal = { name: string; count: number; pence: number };
/** label fits under the bar (Mon, 1–7, Oct); title is the full name shown when it's tapped. */
export type Bar = { label: string; title: string; from: string; to: string; pence: number };
export type Change = { category: Category; deltaPence: number };
export type Insights = {
  totalPence: number;
  previousPence: number;
  purchases: number;
  categories: { category: Category; pence: number; share: number }[];
  shops: ShopTotal[];
  items: ItemTotal[];
  bars: Bar[];
  changes: Change[];
};

/** Bars over time: days for up to a month, weeks for up to about 4 months, months beyond that. */
const MON = (m: number) => MONTH_NAMES[m - 1].slice(0, 3);
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const weekdayOf = (day: string) => (new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7;

/**
 * Bars for the spending chart, each with a short label that fits under it and a full name for when it's tapped.
 * Week: Mon to Sun. Up to 2 weeks: days. Month or up to 9 weeks: weeks (1–7 Dec). Longer: months (Oct, Nov, Dec).
 */
export function barsFor(p: Period, expenses: Expense[]): Bar[] {
  const len = daysBetween(p.from, p.to);
  const buckets: Bar[] = [];
  if (p.kind === 'week' || (p.kind === 'custom' && len <= 14)) {
    for (let d = p.from; d <= p.to; d = shiftDay(d, 1)) {
      const { d: n, m } = parts(d);
      buckets.push({ label: len <= 7 ? WEEKDAYS[weekdayOf(d)] : String(n), title: `${WEEKDAYS[weekdayOf(d)]} ${n} ${MON(m)}`, from: d, to: d, pence: 0 });
    }
  } else if (p.kind === 'month' || (p.kind === 'custom' && len <= 63)) {
    for (let d = p.from; d <= p.to; d = shiftDay(d, 7)) {
      const end = shiftDay(d, 6) < p.to ? shiftDay(d, 6) : p.to;
      const a = parts(d), b = parts(end);
      // A calendar month reads as 1–7, 8–14…; a custom range names the day each week starts (24 Nov, 1 Dec).
      const label = p.kind === 'month' ? `${a.d}–${b.d}` : `${a.d} ${MON(a.m)}`;
      const title = a.m === b.m ? `${a.d}–${b.d} ${MON(a.m)}` : `${a.d} ${MON(a.m)} – ${b.d} ${MON(b.m)}`;
      buckets.push({ label: p.kind === 'month' && a.d === b.d ? String(a.d) : label, title, from: d, to: end, pence: 0 });
    }
  } else {
    let { y, m } = parts(p.from);
    while (ymd(y, m, 1) <= p.to) {
      const from = ymd(y, m, 1) < p.from ? p.from : ymd(y, m, 1);
      const endOfMonth = ymd(y, m, daysInMonth({ year: y, month: m }));
      buckets.push({ label: MON(m), title: `${MONTH_NAMES[m - 1]} ${y}`, from, to: endOfMonth < p.to ? endOfMonth : p.to, pence: 0 });
      m += 1; if (m > 12) { m = 1; y += 1; }
    }
  }
  for (const e of personalOnly(expenses)) {
    const d = dayKey(new Date(e.occurredAt));
    const b = buckets.find((x) => d >= x.from && d <= x.to);
    if (b) b.pence += e.amountPence;
  }
  return buckets;
}

/** Round £ lines for the chart's grid: 0 and up to 3 more, with the top one at or above the biggest bar. */
export function gridLines(maxPence: number): number[] {
  if (maxPence <= 0) return [0];
  const steps = [100, 200, 500, 1000, 2000, 2500, 5000, 10000, 20000, 25000, 50000, 100000, 200000, 250000, 500000, 1000000];
  const step = steps.find((s) => s * 3 >= maxPence) ?? Math.ceil(maxPence / 3 / 1000000) * 1000000;
  const lines = [0];
  while (lines[lines.length - 1] < maxPence) lines.push(lines[lines.length - 1] + step);
  return lines;
}

/** Everything bought as items (from receipts and typed purchases) in a period, optionally in one category. */
export function itemsIn(expenses: Expense[], p: Period, category?: Category | null): ItemTotal[] {
  const by = new Map<string, ItemTotal>();
  for (const e of personalOnly(expenses)) {
    if (!inPeriod(e, p)) continue;
    for (const i of e.items) {
      const cat = i.category ?? e.category ?? OTHER;
      if (category && cat !== category) continue;
      if (i.pricePence < 0) continue; // discounts aren't things you bought; lines typed without a price still count
      const key = i.productKey || i.normalisedName || i.name.toLowerCase();
      const row = by.get(key) ?? { key, name: i.product ?? i.name, count: 0, pence: 0 };
      row.count += Math.max(i.quantity, 1);
      row.pence += i.pricePence;
      by.set(key, row);
    }
  }
  return [...by.values()];
}

export const byCount = (a: ItemTotal, b: ItemTotal) => b.count - a.count || b.pence - a.pence || a.name.localeCompare(b.name);
export const byPence = (a: ItemTotal, b: ItemTotal) => b.pence - a.pence || b.count - a.count || a.name.localeCompare(b.name);

function categoryTotals(expenses: Expense[], p: Period): Map<Category, number> {
  const by = new Map<Category, number>();
  for (const e of personalOnly(expenses)) {
    if (!inPeriod(e, p)) continue;
    for (const a of allocations(e)) by.set(a.category, (by.get(a.category) ?? 0) + a.pence);
  }
  return by;
}

/** Purchases at one shop in a period, newest first. */
export function purchasesAt(expenses: Expense[], p: Period, shop: string): Expense[] {
  return personalOnly(expenses).filter((e) => inPeriod(e, p) && merchantName(e) === shop).sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));
}

/** The first-glance summary for a period. Work expenses are left out; refunds come off. */
export function insights(expenses: Expense[], p: Period): Insights {
  const mine = personalOnly(expenses).filter((e) => inPeriod(e, p));
  const totalPence = mine.reduce((t, e) => t + e.amountPence, 0);
  const prev = shiftPeriod(p, -1);
  const previousPence = personalOnly(expenses).filter((e) => inPeriod(e, prev)).reduce((t, e) => t + e.amountPence, 0);
  const now = categoryTotals(expenses, p);
  const before = categoryTotals(expenses, prev);
  const positive = [...now.values()].filter((v) => v > 0).reduce((t, v) => t + v, 0);
  const categories = [...now.entries()].filter(([, v]) => v > 0)
    .map(([category, pence]) => ({ category, pence, share: positive ? pence / positive : 0 }))
    .sort((a, b) => b.pence - a.pence || a.category.localeCompare(b.category));
  const shopMap = new Map<string, ShopTotal>();
  for (const e of mine) {
    const name = merchantName(e);
    const s = shopMap.get(name) ?? { name, count: 0, pence: 0 };
    s.count += 1; s.pence += e.amountPence;
    shopMap.set(name, s);
  }
  const shops = [...shopMap.values()].sort((a, b) => b.pence - a.pence || a.name.localeCompare(b.name));
  const changes = [...new Set([...now.keys(), ...before.keys()])]
    .map((category) => ({ category, deltaPence: (now.get(category) ?? 0) - (before.get(category) ?? 0) }))
    .filter((c) => Math.abs(c.deltaPence) >= 500 && previousPence > 0)
    .sort((a, b) => Math.abs(b.deltaPence) - Math.abs(a.deltaPence))
    .slice(0, 2);
  return { totalPence, previousPence, purchases: mine.length, categories, shops, items: itemsIn(expenses, p).sort(byCount), bars: barsFor(p, expenses), changes };
}

/** Where the Monday 9am notification opens. */
export const LAST_WEEK_URL = '/insights?week=last';

/** The period Insights opens on: this week, or last week when opened from the Monday notification. */
export function startPeriod(day: string, week?: string | string[], month?: string | string[]): Period {
  // From the home page's "See where it went": that month (this month runs to today).
  if (typeof month === 'string' && /^\d{4}-\d{2}$/.test(month)) return periodFor('month', month === day.slice(0, 7) ? day : `${month}-01`);
  const p = periodFor('week', day);
  return week === 'last' ? shiftPeriod(p, -1) : p;
}

export type ShopStats = { count: number; totalPence: number; averagePence: number; categories: { category: Category; pence: number; share: number }[] };

/** One shop at a glance: how many purchases, total, average per purchase, and which categories it counts under. */
export function shopStats(list: Expense[]): ShopStats {
  const totalPence = list.reduce((t, e) => t + e.amountPence, 0);
  const by = new Map<Category, number>();
  for (const e of list) for (const a of allocations(e)) by.set(a.category, (by.get(a.category) ?? 0) + a.pence);
  const categories = [...by.entries()].filter(([, p]) => p !== 0).map(([category, pence]) => ({ category, pence, share: totalPence > 0 ? pence / totalPence : 0 }))
    .sort((a, b) => b.pence - a.pence);
  return { count: list.length, totalPence, averagePence: list.length ? Math.round(totalPence / list.length) : 0, categories };
}

/** Every purchase at one shop, ever, newest first (your own part only). */
export const allPurchasesAt = (expenses: Expense[], shop: string): Expense[] =>
  personalOnly(expenses).filter((e) => merchantName(e) === shop).sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));

/** A period as route params, for opening detail pages. */
export const periodParams = (p: Period) => ({ kind: p.kind, from: p.from, to: p.to });

/** Which visit to this shop a purchase was (1 for the first), counting only your own purchases. */
export function visitNumber(expenses: Expense[], e: Expense): number {
  const shop = merchantName(e);
  return personalOnly(expenses).filter((x) => merchantName(x) === shop && (x.occurredAt < e.occurredAt || (x.occurredAt === e.occurredAt && x.id <= e.id))).length;
}
