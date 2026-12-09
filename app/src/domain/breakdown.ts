import { Expense, OTHER } from './types';
import { personalOnly } from './work';

/** A piece of an expense counted under one category. */
export type Allocation = { expenseId: string; category: string; pence: number; merchant: string; itemName: string | null; occurredAt: string };

export const merchantName = (e: Expense) => e.merchant?.trim() || e.note?.trim() || 'Unknown';

/**
 * Splits an expense across categories. Receipt lines with their own category
 * (paracetamol in a Tesco shop) count there; whatever is left counts under the
 * expense's category. An expense with no items is one allocation.
 */
export function allocations(e: Expense): Allocation[] {
  const base = e.category ?? OTHER;
  const merchant = merchantName(e);
  const own = e.items.filter((i) => i.category && i.category !== base);
  if (!own.length) return [{ expenseId: e.id, category: base, pence: e.amountPence, merchant, itemName: null, occurredAt: e.occurredAt }];
  const out: Allocation[] = own.map((i) => ({ expenseId: e.id, category: i.category!, pence: i.pricePence, merchant, itemName: i.name, occurredAt: e.occurredAt }));
  const rest = e.amountPence - own.reduce((t, i) => t + i.pricePence, 0);
  if (rest !== 0) out.unshift({ expenseId: e.id, category: base, pence: rest, merchant, itemName: null, occurredAt: e.occurredAt });
  return out;
}

export type MerchantLine = { name: string; pence: number; count: number };
export type CategoryGroup = {
  name: string;
  pence: number;
  /** Number of purchases that count here (a split receipt counts in each). */
  count: number;
  /** Share of the month's spending, 0 to 1. */
  share: number;
  merchants: MerchantLine[];
  allocations: Allocation[];
};

const byTotal = <T extends { pence: number; name: string }>(a: T, b: T) => b.pence - a.pence || a.name.localeCompare(b.name);

/** Spending grouped by category, biggest first. Work expenses are included only if asked. */
export function categoryGroups(expenses: Expense[], options: { includeWork?: boolean } = {}): CategoryGroup[] {
  const all = (options.includeWork ? expenses : personalOnly(expenses)).flatMap(allocations);
  const grand = all.reduce((t, a) => t + a.pence, 0);
  const groups = new Map<string, Allocation[]>();
  for (const a of all) groups.set(a.category, [...(groups.get(a.category) ?? []), a]);
  return [...groups.entries()].map(([name, list]) => {
    const pence = list.reduce((t, a) => t + a.pence, 0);
    const shops = new Map<string, MerchantLine>();
    for (const a of list) {
      const m = shops.get(a.merchant) ?? { name: a.merchant, pence: 0, count: 0 };
      shops.set(a.merchant, { ...m, pence: m.pence + a.pence, count: m.count + 1 });
    }
    return {
      name, pence,
      count: new Set(list.map((a) => a.expenseId)).size,
      share: grand > 0 ? Math.max(pence / grand, 0) : 0,
      merchants: [...shops.values()].sort(byTotal),
      allocations: [...list].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt)),
    };
  }).sort(byTotal);
}
