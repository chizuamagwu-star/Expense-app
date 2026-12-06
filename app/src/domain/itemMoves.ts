import { allocations } from './breakdown';
import { AppState, Category, Expense, OTHER } from './types';

/** The category a receipt line counts under: its own, or the purchase's. */
export const itemCategory = (e: Expense, itemId: string): Category => {
  const item = e.items.find((i) => i.id === itemId);
  return item?.category ?? e.category ?? OTHER;
};

/** A receipt's total per category, biggest first, for the filter buttons on the purchase screen. */
export function receiptCategories(e: Expense): { category: Category; pence: number }[] {
  const by = new Map<Category, number>();
  for (const a of allocations(e)) by.set(a.category, (by.get(a.category) ?? 0) + a.pence);
  return [...by.entries()].map(([category, pence]) => ({ category, pence })).sort((a, b) => b.pence - a.pence || a.category.localeCompare(b.category));
}

/**
 * Moves one receipt line to another category (a meal deal in a Sainsbury's shop to Eating out).
 * The app remembers it for that item, so next time it goes there by itself.
 */
export function moveItem(state: AppState, expenseId: string, itemId: string, category: Category): AppState {
  const e = state.expenses.find((x) => x.id === expenseId);
  const item = e?.items.find((i) => i.id === itemId);
  if (!e || !item) return state;
  const expenses = state.expenses.map((x) => (x.id !== expenseId ? x : {
    ...x, status: 'confirmed' as const,
    items: x.items.map((i) => (i.id === itemId ? { ...i, category } : i)),
  }));
  const key = item.normalisedName;
  return { ...state, expenses, itemRules: key ? { ...state.itemRules, [key]: category } : state.itemRules };
}

/** Gives new receipt lines the categories the user chose before for the same item. */
export function applyItemRules(e: Expense, rules: Record<string, Category> | undefined): Expense {
  if (!rules || !e.items.some((i) => rules[i.normalisedName])) return e;
  return { ...e, items: e.items.map((i) => (rules[i.normalisedName] ? { ...i, category: rules[i.normalisedName] } : i)) };
}
