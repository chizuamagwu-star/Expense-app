import { daysInMonth, dayKey, Month, monthKey } from './month';
import { ParsedReceipt } from './receipt';
import { AppState, Category, Expense, OTHER } from './types';
import { personalOnly, personalPence } from './work';

/** Spending per London calendar day in a month (refunds come off, work is left out), keyed by day of month. */
export function dailyTotals(expenses: Expense[], month: Month): Map<number, number> {
  const prefix = `${monthKey(month)}-`;
  const totals = new Map<number, number>();
  for (const e of personalOnly(expenses)) {
    const key = dayKey(new Date(e.occurredAt));
    if (!key.startsWith(prefix)) continue;
    const day = Number(key.slice(8));
    totals.set(day, (totals.get(day) ?? 0) + e.amountPence);
  }
  return totals;
}

/** Calendar rows for a month, Monday first. null pads the days before the 1st and after the last day. */
export function calendarWeeks(month: Month): (number | null)[][] {
  const first = new Date(Date.UTC(month.year, month.month - 1, 1)).getUTCDay(); // 0 = Sunday
  const lead = (first + 6) % 7;
  const cells: (number | null)[] = [...Array(lead).fill(null), ...Array.from({ length: daysInMonth(month) }, (_, i) => i + 1)];
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, w) => cells.slice(w * 7, w * 7 + 7));
}

/** Everything bought on one London day ("2026-12-05"), newest first. Work expenses included and marked. */
export function expensesOn(expenses: Expense[], day: string): Expense[] {
  return expenses.filter((e) => dayKey(new Date(e.occurredAt)) === day).sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));
}

/** Short amount for a calendar cell: "£35.34", or "£135" once it's £100 or more. */
export function cellAmount(pence: number): string {
  const pounds = pence / 100;
  return Math.abs(pounds) >= 100 ? `£${Math.round(pounds)}` : `£${pounds.toFixed(2)}`;
}

export type SpendingFilter = { text?: string; category?: Category | null };

/** Search by shop, item or note; filter by category. Newest first. */
export function searchExpenses(expenses: Expense[], f: SpendingFilter): Expense[] {
  const words = (f.text ?? '').toLowerCase().split(/\s+/).filter(Boolean);
  return expenses
    .filter((e) => !f.category || e.category === f.category || e.items.some((i) => i.category === f.category))
    .filter((e) => {
      if (!words.length) return true;
      const hay = [e.merchant, e.merchantRaw, e.note, ...e.items.map((i) => i.name)].filter(Boolean).join(' ').toLowerCase();
      return words.every((w) => hay.includes(w));
    })
    .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));
}

/** Groups a newest-first list by London day for display. */
export function groupByDay(expenses: Expense[]): { day: string; totalPence: number; expenses: Expense[] }[] {
  const out: { day: string; totalPence: number; expenses: Expense[] }[] = [];
  for (const e of expenses) {
    const day = dayKey(new Date(e.occurredAt));
    const last = out[out.length - 1];
    if (last && last.day === day) { last.expenses.push(e); last.totalPence += personalPence(e); }
    else out.push({ day, totalPence: personalPence(e), expenses: [e] });
  }
  return out;
}

export type ExpenseEdit = { amountPence?: number; merchant?: string | null; category?: Category | null; occurredAt?: string; isWork?: boolean; note?: string | null };

/** The user's correction always wins, and marks the expense as confirmed. */
export function editExpense(state: AppState, id: string, edit: ExpenseEdit): AppState {
  return { ...state, expenses: state.expenses.map((e) => (e.id === id ? { ...e, ...edit, status: 'confirmed', confidence: 1 } : e)) };
}

export function deleteExpense(state: AppState, id: string): AppState {
  return { ...state, expenses: state.expenses.filter((e) => e.id !== id) };
}

/**
 * Joins two photos of one long receipt. Lines the photos share where they overlap are kept once:
 * the second photo's opening lines that repeat the first photo's closing lines are dropped.
 */
export function mergeReceiptParts(first: ParsedReceipt, second: ParsedReceipt): ParsedReceipt {
  const same = (a: { name: string; pricePence: number }, b: { name: string; pricePence: number }) =>
    a.pricePence === b.pricePence && a.name.toLowerCase().replace(/\s+/g, ' ') === b.name.toLowerCase().replace(/\s+/g, ' ');
  let overlap = 0;
  for (let n = Math.min(first.items.length, second.items.length); n > 0; n--) {
    const tail = first.items.slice(first.items.length - n);
    if (tail.every((line, i) => same(line, second.items[i]))) { overlap = n; break; }
  }
  return {
    merchant: first.merchant ?? second.merchant,
    merchantRaw: first.merchantRaw ?? second.merchantRaw,
    // The total is printed at the bottom, so the later photo's total wins.
    totalPence: second.totalPence ?? first.totalPence,
    date: first.date ?? second.date,
    items: [...first.items, ...second.items.slice(overlap)],
    ...(first.journey ?? second.journey ? { journey: first.journey ?? second.journey } : {}),
    ...(first.adjustments?.length || second.adjustments?.length ? { adjustments: [...(first.adjustments ?? []), ...(second.adjustments ?? [])] } : {}),
    // VAT is printed at the bottom too.
    ...(second.vatPence ?? first.vatPence ? { vatPence: second.vatPence ?? first.vatPence } : {}),
    ...(second.vatNumber || first.vatNumber ? { vatNumber: second.vatNumber || first.vatNumber }
      : second.vatNumber === null || first.vatNumber === null ? { vatNumber: null } : {}),
  };
}

/** The categories a list of purchases falls under, biggest first, for filter buttons. Work purchases are counted at £0. */
export function categoriesIn(expenses: Expense[]): { category: Category; pence: number; count: number }[] {
  const by = new Map<Category, { category: Category; pence: number; count: number }>();
  for (const e of expenses) {
    const c = e.category ?? OTHER;
    const row = by.get(c) ?? { category: c, pence: 0, count: 0 };
    row.pence += personalPence(e);
    row.count += 1;
    by.set(c, row);
  }
  return [...by.values()].sort((a, b) => b.pence - a.pence || a.category.localeCompare(b.category));
}
