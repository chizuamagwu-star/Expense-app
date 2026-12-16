import { allocations } from './breakdown';
import { displayName, normaliseItemName } from './grocery';
import { AppState, Category, Expense, LineItem, newId, OTHER } from './types';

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

export type BoughtLine = { name: string; quantity: number; pricePence: number | null };

/**
 * Adds what you bought to a purchase that came in as a total only (a card tap, TfL).
 * The total never changes. Lines follow the purchase's category until you move one.
 * Returns the state unchanged if the name is blank or the price would take the lines past the total.
 */
export function addBoughtItem(state: AppState, expenseId: string, line: BoughtLine): AppState {
  const e = state.expenses.find((x) => x.id === expenseId);
  const name = line.name.trim().replace(/\s+/g, ' ');
  if (!e || !name || line.quantity < 1) return state;
  const pence = Math.max(0, line.pricePence ?? 0);
  const listed = e.items.reduce((t, i) => t + Math.max(0, i.pricePence), 0);
  if (e.amountPence > 0 && listed + pence > e.amountPence) return state;
  const key = normaliseItemName(name);
  const item: LineItem = {
    id: newId(), name: displayName(name), normalisedName: key, pricePence: pence, quantity: Math.round(line.quantity),
    category: state.itemRules?.[key] ?? null,
  };
  return { ...state, expenses: state.expenses.map((x) => (x.id === expenseId ? { ...x, items: [...x.items, item] } : x)) };
}

/** How much of the total the listed lines don't cover yet. */
export const leftToList = (e: Expense): number => e.amountPence - e.items.reduce((t, i) => t + Math.max(0, i.pricePence), 0);

/** Takes one line you added back off. */
export function removeBoughtItem(state: AppState, expenseId: string, itemId: string): AppState {
  return { ...state, expenses: state.expenses.map((x) => (x.id === expenseId ? { ...x, items: x.items.filter((i) => i.id !== itemId) } : x)) };
}
