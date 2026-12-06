import { categoryGroups } from './breakdown';
import { expensesIn } from './limit';
import { Month, monthKey } from './month';
import { AppState, StudentType } from './types';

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
