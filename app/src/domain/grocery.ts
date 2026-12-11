import { Month, monthKey, monthOf, previousMonth } from './month';
import { AppState, GroceryItem, GrocerySource, newId } from './types';

const SIZE = /\b\d+(\.\d+)?\s*(ml|l|litre|litres|liter|g|kg|pt|pint|pints|pk|pack|x)\b|\bx\s*\d+\b|\b\d+\s*x\b/gi;

/** Splits "2 oat milk" into 2 and "oat milk". Quantities 1 to 99 at the start only. */
export function splitQuantity(text: string): { quantity: number; name: string } {
  const trimmed = text.trim();
  const m = /^(\d+)\s+(.+)$/.exec(trimmed);
  if (m) { const n = parseInt(m[1], 10); if (n >= 1 && n <= 99) return { quantity: n, name: m[2].trim() }; }
  return { quantity: 1, name: trimmed };
}

function singular(w: string): string {
  if (w.length <= 3) return w;
  if (w.endsWith('ies')) return w.slice(0, -3) + 'y';
  if (w.endsWith('oes')) return w.slice(0, -2);
  if (w.endsWith('ss') || w.endsWith('us')) return w;
  if (w.endsWith('s')) return w.slice(0, -1);
  return w;
}

/** "Oat Milk 1L" and "oat milk" are the same item. */
export function normaliseItemName(name: string): string {
  return name.replace(SIZE, ' ').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').split(' ').filter(Boolean).map(singular).join(' ');
}

export function displayName(name: string): string {
  const t = name.trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

/** Unticked first in list order, then ticked. */
export function listFor(groceries: GroceryItem[], month: Month): GroceryItem[] {
  const key = monthKey(month);
  return groceries.filter((g) => g.monthKey === key).sort((a, b) =>
    a.isTicked !== b.isTicked ? (a.isTicked ? 1 : -1) : a.sortOrder - b.sortOrder || a.addedAt.localeCompare(b.addedAt));
}

export const staples = (groceries: GroceryItem[]) =>
  groceries.filter((g) => g.isStaple && g.monthKey === null).sort((a, b) => a.name.localeCompare(b.name, 'en-GB'));

const nextOrder = (items: GroceryItem[]) => items.reduce((m, i) => Math.max(m, i.sortOrder), -1) + 1;

/** Adds to a month's list. The same item is never added twice; a ticked one is unticked. */
export function addItem(state: AppState, text: string, source: GrocerySource, month: Month, now: Date): AppState {
  const { quantity, name } = splitQuantity(text);
  const key = normaliseItemName(name);
  if (!key) return state;
  const current = listFor(state.groceries, month);
  const existing = current.find((g) => g.normalisedName === key);
  if (existing) {
    if (!existing.isTicked) return state;
    return { ...state, groceries: state.groceries.map((g) => (g.id === existing.id ? { ...g, isTicked: false, quantity } : g)) };
  }
  const item: GroceryItem = {
    id: newId(), name: displayName(name), normalisedName: key, quantity, source, isTicked: false,
    monthKey: monthKey(month), isStaple: false, addedAt: now.toISOString(), sortOrder: nextOrder(current),
  };
  return { ...state, groceries: [...state.groceries, item] };
}

export function addStaple(state: AppState, text: string): AppState {
  const { quantity, name } = splitQuantity(text);
  const key = normaliseItemName(name);
  if (!key || staples(state.groceries).some((s) => s.normalisedName === key)) return state;
  const staple: GroceryItem = {
    id: newId(), name: displayName(name), normalisedName: key, quantity, source: 'staple', isTicked: false,
    monthKey: null, isStaple: true, addedAt: new Date(0).toISOString(), sortOrder: 0,
  };
  return { ...state, groceries: [...state.groceries, staple] };
}

export const removeGrocery = (state: AppState, id: string): AppState => ({ ...state, groceries: state.groceries.filter((g) => g.id !== id) });
export const toggleGrocery = (state: AppState, id: string): AppState =>
  ({ ...state, groceries: state.groceries.map((g) => (g.id !== id ? g
    // Un-ticking something receipts ticked means "I still need it": stop ticking it automatically.
    : { ...g, isTicked: !g.isTicked, ...(g.isTicked && g.autoTicked ? { autoTicked: false } : {}) })) });

export type GenerationResult = { staples: number; carriedOver: number; regulars: number; total: number };

/** Items from receipts bought in at least 2 of the 3 months before `month`. */
export function regularBuys(state: AppState, month: Month): { name: string; key: string }[] {
  const p1 = previousMonth(month), p2 = previousMonth(p1), p3 = previousMonth(p2);
  const window = new Set([p1, p2, p3].map(monthKey));
  const months = new Map<string, Set<string>>();
  const names = new Map<string, string>();
  for (const e of state.expenses) {
    const mk = monthKey(monthOf(new Date(e.occurredAt)));
    if (!window.has(mk)) continue;
    for (const line of e.items) {
      if (line.pricePence <= 0) continue;
      const key = normaliseItemName(line.normalisedName || line.name);
      if (!key) continue;
      if (!months.has(key)) months.set(key, new Set());
      months.get(key)!.add(mk);
      if (!names.has(key)) names.set(key, displayName(line.name.toLowerCase()));
    }
  }
  return [...months.entries()].filter(([, s]) => s.size >= 2).map(([k]) => k).sort().map((key) => ({ name: names.get(key)!, key }));
}

/** The one tap: staples, last month's unticked items, then regular buys. Tapping twice changes nothing. */
export function generateList(state: AppState, month: Month, now: Date): { state: AppState; result: GenerationResult } {
  const current = listFor(state.groceries, month);
  const onList = new Set(current.map((g) => g.normalisedName));
  let order = nextOrder(current);
  const added: GroceryItem[] = [];
  const result = { staples: 0, carriedOver: 0, regulars: 0, total: 0 };
  const append = (name: string, key: string, quantity: number, source: GrocerySource) => {
    if (!key || onList.has(key)) return false;
    added.push({ id: newId(), name, normalisedName: key, quantity, source, isTicked: false, monthKey: monthKey(month), isStaple: false, addedAt: now.toISOString(), sortOrder: order++ });
    onList.add(key);
    return true;
  };
  for (const s of staples(state.groceries)) if (append(s.name, s.normalisedName, s.quantity, 'staple')) result.staples++;
  for (const old of listFor(state.groceries, previousMonth(month))) if (!old.isTicked && append(old.name, old.normalisedName, old.quantity, old.source)) result.carriedOver++;
  for (const r of regularBuys(state, month)) if (append(r.name, r.key, 1, 'receipt')) result.regulars++;
  result.total = result.staples + result.carriedOver + result.regulars;
  return { state: { ...state, groceries: [...state.groceries, ...added] }, result };
}
