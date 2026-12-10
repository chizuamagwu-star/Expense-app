import { categoryGroups } from './breakdown';
import { expensesIn } from './limit';
import { Month, monthKey } from './month';
import { AppState, StudentType } from './types';
import { personalOnly } from './work';

export const UK_CITIES = ['London', 'Manchester', 'Birmingham', 'Leeds', 'Glasgow', 'Edinburgh', 'Bristol', 'Liverpool', 'Other'] as const;

/**
 * Everything that would leave the phone for one month, and nothing more:
 * city, student type and category totals rounded to the nearest £5.
 * No names, shops, items, dates, exact amounts or any id.
 */
export type SharedMonth = {
  month: string; // "2026-12"
  city: string;
  studentType: StudentType | null;
  totals: { category: string; pounds: number }[];
};

export function roundToFivePounds(pence: number): number {
  return Math.round(pence / 500) * 5;
}

/** Null when the user turned sharing off, or there is nothing to share. Work expenses are left out. */
export function sharedMonth(state: AppState, month: Month): SharedMonth | null {
  if (!state.profile.shareTotals || !state.profile.onboardedAt) return null;
  const groups = categoryGroups(expensesIn(state.expenses, month));
  const totals = groups.map((g) => ({ category: g.name, pounds: roundToFivePounds(g.pence) })).filter((t) => t.pounds > 0);
  if (!totals.length) return null;
  return { month: monthKey(month), city: state.profile.city, studentType: state.profile.studentType, totals };
}

/** A group's figures are shown only when this many people shared that month. */
export const MIN_PEOPLE_FOR_AVERAGES = 20;

/** The month's random submission key, creating one if needed. Keys older than last month are dropped. */
export function submissionKeyFor(state: AppState, month: Month, makeKey: () => string): { state: AppState; key: string } {
  const key = monthKey(month);
  const existing = state.submissionKeys[key];
  if (existing) return { state, key: existing };
  const fresh = makeKey();
  const kept = Object.fromEntries(Object.entries(state.submissionKeys).filter(([k]) => k >= previousMonthKey(month)));
  return { state: { ...state, submissionKeys: { ...kept, [key]: fresh } }, key: fresh };
}

function previousMonthKey(m: Month): string {
  return monthKey(m.month === 1 ? { year: m.year - 1, month: 12 } : { year: m.year, month: m.month - 1 });
}

/** Monday of the week, as YYYY-MM-DD (UK date). Only the week is shared, never the day. */
export function weekStart(d: Date): string {
  const day = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const back = (day.getUTCDay() + 6) % 7;
  day.setUTCDate(day.getUTCDate() - back);
  return day.toISOString().slice(0, 10);
}

/**
 * Item prices that would leave the phone for one week: product, price for one, shop chain and city.
 * Only from receipts and item photos at shops we recognise, never work expenses, and nothing at all
 * when sharing is off.
 */
export type SharedPriceWeek = { week: string; area: string; items: { item_key: string; item_name: string; price_pence: number; chain: string }[] };

export function sharedPrices(state: AppState, now: Date, days = 14): SharedPriceWeek[] {
  if (!state.profile.shareTotals || !state.profile.onboardedAt) return [];
  const since = now.getTime() - days * 86_400_000;
  const weeks = new Map<string, Map<string, SharedPriceWeek['items'][number]>>();
  for (const e of personalOnly(state.expenses)) {
    if (!e.merchant || Date.parse(e.occurredAt) < since) continue;
    if (e.source !== 'receipt' && e.source !== 'item-photo') continue;
    const week = weekStart(new Date(e.occurredAt));
    const items = weeks.get(week) ?? new Map();
    for (const i of e.items) {
      if (!i.productKey || i.pricePence <= 0) continue;
      // The shelf price, before your own discounts, so other students see a fair comparison.
      const unit = Math.round((i.shelfPence ?? i.pricePence) / Math.max(i.quantity, 1));
      if (unit < 1 || unit > 50_000) continue;
      items.set(`${i.productKey}|${e.merchant}`, { item_key: i.productKey, item_name: i.name.slice(0, 80), price_pence: unit, chain: e.merchant.slice(0, 40) });
    }
    if (items.size) weeks.set(week, items);
  }
  return [...weeks.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([week, items]) => ({ week, area: state.profile.city, items: [...items.values()] }));
}
