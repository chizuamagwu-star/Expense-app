import { manualExpense } from './manualEntry';
import { ukMerchants } from './merchants';
import { parseQuickAdd, QuickAddError } from './quickAdd';
import { daysInMonth, dayKey, monthKey, monthOf, previousDayKey, ukDateParts, ukHour } from './month';
import { AppState, Bill, Category, Expense, newId } from './types';
import { personalOnly } from './work';

/** From this hour (London) the app asks about today; before it, about yesterday if that went unanswered. */
export const EVENING_HOUR = 22;

export const CHECK_IN_OPTIONS: { id: string; label: string; icon: string; category: Category; what: string }[] = [
  { id: 'transport', label: 'Transport', icon: '🚇', category: 'Transport', what: 'Travel' },
  { id: 'groceries', label: 'Groceries', icon: '🛒', category: 'Groceries', what: 'Groceries' },
  { id: 'dinner', label: 'Dinner', icon: '🍽️', category: 'Eating out', what: 'Dinner' },
  { id: 'bite', label: 'Quick bite', icon: '🥪', category: 'Eating out', what: 'Quick bite' },
  { id: 'coffee', label: 'Coffee', icon: '☕', category: 'Eating out', what: 'Coffee' },
  { id: 'bills', label: 'Bills', icon: '🧾', category: 'Bills', what: 'Bill' },
];

export type CheckIn = { day: string; when: 'today' | 'yesterday' };

/**
 * Which day to ask "Did you forget anything?" about, or null.
 * From 10pm: today. Before then: yesterday, if it wasn't answered and the user was already using the app.
 */
export function checkInDue(state: AppState, now: Date): CheckIn | null {
  const started = state.profile.onboardedAt ? dayKey(new Date(state.profile.onboardedAt)) : null;
  if (!started) return null;
  const today = dayKey(now);
  if (ukHour(now) >= EVENING_HOUR) return state.checkIns[today] ? null : { day: today, when: 'today' };
  const yesterday = previousDayKey(today);
  if (yesterday < started || state.checkIns[yesterday]) return null;
  return { day: yesterday, when: 'yesterday' };
}

/** Marks a day as answered ("No, all done" or after adding something). */
export function answerCheckIn(state: AppState, day: string): AppState {
  // Keep the last 60 answers so the record doesn't grow for ever.
  const kept = Object.keys(state.checkIns).sort().slice(-59);
  return { ...state, checkIns: { ...Object.fromEntries(kept.map((k) => [k, true as const])), [day]: true } };
}

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
};

/** The amount and shop to suggest for a check-in button: what was used last time, else the usual in that category. */
export function usualFor(state: AppState, optionId: string, now: Date): { merchant: string | null; pence: number } | null {
  const saved = state.checkInUsual[optionId];
  if (saved) return saved;
  const option = CHECK_IN_OPTIONS.find((o) => o.id === optionId);
  if (!option || optionId === 'bills') return null;
  const since = now.getTime() - 60 * 86400000;
  const recent = personalOnly(state.expenses).filter((e) => e.category === option.category && e.amountPence > 0 && new Date(e.occurredAt).getTime() >= since);
  if (!recent.length) return null;
  const counts = new Map<string, number>();
  for (const e of recent) if (e.merchant) counts.set(e.merchant, (counts.get(e.merchant) ?? 0) + 1);
  const merchant = [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  const pool = merchant ? recent.filter((e) => e.merchant === merchant) : recent;
  return { merchant, pence: median(pool.map((e) => e.amountPence)) };
}

/** Adds a forgotten purchase to the given day and remembers it as the usual for that button. */
export function addForgotten(state: AppState, day: string, optionId: string, pence: number, merchant: string | null): AppState {
  const option = CHECK_IN_OPTIONS.find((o) => o.id === optionId);
  if (!option || !Number.isInteger(pence) || pence <= 0) return state;
  const shop = merchant?.trim() || null;
  const e = manualExpense({ what: shop ? '' : option.what, pricePence: pence, where: shop ?? undefined, occurredAt: new Date(`${day}T12:00:00Z`) }, state.rules);
  const expense: Expense = { ...e, category: option.category, note: option.what, confidence: 1 };
  return answerCheckIn({
    ...state,
    expenses: [...state.expenses, expense],
    checkInUsual: { ...state.checkInUsual, [optionId]: { merchant: shop ?? option.what, pence } },
  }, day);
}

/** The next day a bill falls due on or after a given day ("2026-12-06"). */
export function nextDueDay(dayOfMonth: number, from: string): string {
  let { year, month } = { year: Number(from.slice(0, 4)), month: Number(from.slice(5, 7)) };
  for (let i = 0; i < 2; i++) {
    const d = Math.min(dayOfMonth, daysInMonth({ year, month }));
    const key = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    if (key >= from) return key;
    month += 1; if (month > 12) { month = 1; year += 1; }
  }
  return from;
}

export type NewBill = { name: string; amountPence: number; dayOfMonth: number; category: Category };

/** Adds a regular bill. It's first added on its next due day from today, so a bill already paid isn't counted twice. */
export function addBill(state: AppState, b: NewBill, now: Date): AppState {
  const name = b.name.trim();
  if (!name || !Number.isInteger(b.amountPence) || b.amountPence <= 0 || b.dayOfMonth < 1 || b.dayOfMonth > 31) return state;
  const bill: Bill = { id: newId(), name, amountPence: b.amountPence, dayOfMonth: b.dayOfMonth, category: b.category, startsOn: nextDueDay(b.dayOfMonth, dayKey(now)), addedFor: [] };
  return addDueBills({ ...state, bills: [...state.bills, bill] }, now);
}

export function removeBill(state: AppState, id: string): AppState {
  return { ...state, bills: state.bills.filter((b) => b.id !== id) };
}

/** Adds this month's bills whose day has come. Safe to run on every change. */
export function addDueBills(state: AppState, now: Date): AppState {
  if (!state.bills?.length) return state;
  const today = dayKey(now);
  const month = monthOf(now);
  const mk = monthKey(month);
  const { day } = ukDateParts(now);
  let changed = false;
  const added: Expense[] = [];
  const bills = state.bills.map((b) => {
    const dueDay = Math.min(b.dayOfMonth, daysInMonth(month));
    const due = `${mk}-${String(dueDay).padStart(2, '0')}`;
    if (b.addedFor.includes(mk) || dueDay > day || due < b.startsOn || due > today) return b;
    changed = true;
    const e = manualExpense({ what: b.name, pricePence: b.amountPence, occurredAt: new Date(`${due}T12:00:00Z`) }, state.rules);
    added.push({ ...e, merchant: b.name, category: b.category, note: 'Regular bill', confidence: 1 });
    return { ...b, addedFor: [...b.addedFor.slice(-23), mk] };
  });
  return changed ? { ...state, bills, expenses: [...state.expenses, ...added] } : state;
}

/** "Something else": one typed line such as "haircut 12" or "Boots 6.50", added to the given day. */
export function addTypedForgotten(state: AppState, day: string, text: string): { state: AppState; error: string | null } {
  let q;
  try { q = parseQuickAdd(text); } catch (e) {
    const reason = e instanceof QuickAddError ? e.reason : 'empty';
    return { state, error: reason === 'moreThanOneAmount' ? 'Use just one amount, for example "haircut 12"' : 'Add an amount, for example "haircut 12"' };
  }
  const shop = ukMerchants.match(q.description) ? q.description : '';
  const e = manualExpense({ what: shop ? '' : q.description, pricePence: q.pence, where: shop, occurredAt: new Date(`${day}T12:00:00Z`), isWork: q.isWork }, state.rules);
  return { state: answerCheckIn({ ...state, expenses: [...state.expenses, e] }, day), error: null };
}

/** 10pm London on a "2026-12-06" day, as a moment (works through summer time). */
export function eveningOf(day: string): Date {
  for (const utcHour of [22, 21]) {
    const d = new Date(`${day}T${utcHour}:00:00Z`);
    if (ukHour(d) === EVENING_HOUR && dayKey(d) === day) return d;
  }
  return new Date(`${day}T22:00:00Z`);
}

/** The next few 10pm reminders still worth sending: in the future and for days not yet answered. */
export function upcomingReminders(state: AppState, now: Date, count = 3): Date[] {
  const out: Date[] = [];
  let day = dayKey(now);
  for (let i = 0; out.length < count && i < count + 3; i++) {
    const at = eveningOf(day);
    if (at > now && !state.checkIns[day]) out.push(at);
    const d = new Date(`${day}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + 1); day = d.toISOString().slice(0, 10);
  }
  return out;
}
