import { addItem, displayName, listFor, normaliseItemName, staples } from './grocery';
import { dayKey, Month, monthKey, monthOf } from './month';
import { AppState, Expense, GroceryItem, LineItem, newId } from './types';

export type Section = 'food' | 'household';

const HOUSEHOLD_WORDS = ['washing up', 'bleach', 'detergent', 'toilet roll', 'toilet tissue', 'kitchen roll', 'bin bag', 'bin bags', 'sponge', 'sponges',
  'cleaner', 'laundry', 'fabric conditioner', 'dishwasher', 'cling film', 'foil', 'tissues', 'wipes', 'fairy', 'dettol', 'domestos', 'persil', 'flash'];
const SKIP_WORDS = ['carrier bag', 'bag for life', 'bag charge', 'bags', 'deposit', 'gift card', 'top up', 'lottery', 'cashback'];

const has = (name: string, words: string[]) => { const t = ` ${name.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ')} `; return words.some((w) => t.includes(` ${w} `)); };

/** Whether a receipt line belongs on a grocery list, and in which part. Discounts, bags and non-grocery buys are left out. */
export function grocerySection(line: LineItem, expense: Expense): Section | null {
  if (line.pricePence <= 0 || has(line.name, SKIP_WORDS)) return null;
  if (has(line.name, HOUSEHOLD_WORDS) || line.category === 'Personal care' || line.category === 'Health') return 'household';
  if (line.category === null && expense.category === 'Groceries') return 'food';
  return null;
}

export function sectionOfName(name: string): Section {
  return has(name, HOUSEHOLD_WORDS) || /shampoo|toothpaste|deodorant|soap|shower gel|razor|paracetamol|ibuprofen/i.test(name) ? 'household' : 'food';
}

const nameOf = (l: LineItem) => l.product ?? l.name;
const keyOf = (l: LineItem) => normaliseItemName(nameOf(l));

export type GroceryLine = { expenseId: string; day: string; shop: string | null; name: string; key: string; quantity: number; pricePence: number; unitPence: number; section: Section };

/** Every grocery line ever bought, newest first. */
export function groceryLines(expenses: Expense[]): GroceryLine[] {
  const out: GroceryLine[] = [];
  for (const e of expenses) {
    if (e.isWork) continue;
    for (const l of e.items) {
      const section = grocerySection(l, e);
      const key = keyOf(l);
      if (!section || !key) continue;
      const q = Math.max(l.quantity, 1);
      out.push({ expenseId: e.id, day: dayKey(new Date(e.occurredAt)), shop: e.merchant, name: l.product ? l.product : displayName(l.name.toLowerCase()), key, quantity: q, pricePence: l.pricePence, unitPence: Math.round(l.pricePence / q), section });
    }
  }
  return out.sort((a, b) => b.day.localeCompare(a.day));
}

export type Suggestion = { key: string; name: string; quantity: number; section: Section };

const DAY = 86_400_000;
export const LEARNING_DAYS = 28;

/**
 * What this month's list should hold, learned from receipts.
 * In the first 4 weeks after the first grocery receipt, everything bought goes on.
 * After that, only things bought in at least 2 different weeks of the last 4, so one-offs drop off.
 * Quantity is how many were bought over those 4 weeks, which is about a month's worth.
 */
export function suggestions(expenses: Expense[], now: Date): Suggestion[] {
  const lines = groceryLines(expenses);
  if (!lines.length) return [];
  const firstDay = lines[lines.length - 1].day;
  const learning = now.getTime() - Date.parse(`${firstDay}T00:00:00Z`) < LEARNING_DAYS * DAY;
  const since = dayKey(new Date(now.getTime() - LEARNING_DAYS * DAY));
  const byKey = new Map<string, { name: string; section: Section; qty: number; weeks: Set<number> }>();
  for (const l of lines) {
    if (l.day < since) continue;
    const g = byKey.get(l.key) ?? { name: l.name, section: l.section, qty: 0, weeks: new Set<number>() };
    g.qty += l.quantity;
    g.weeks.add(Math.floor((now.getTime() - Date.parse(`${l.day}T12:00:00Z`)) / (7 * DAY)));
    byKey.set(l.key, g);
  }
  return [...byKey.entries()]
    .filter(([, g]) => learning || g.weeks.size >= 2)
    .map(([key, g]) => ({ key, name: g.name, quantity: Math.min(Math.max(g.qty, 1), 99), section: g.section }))
    .sort((a, b) => (a.section === b.section ? a.name.localeCompare(b.name, 'en-GB') : a.section === 'food' ? -1 : 1));
}

/**
 * Keeps this month's list up to date by itself: pinned items and learned items are added once,
 * never anything the user removed this month, and the user's own changes (ticks, quantities) are kept.
 */
export function syncAutoList(state: AppState, now: Date): AppState {
  const month = monthOf(now);
  const mk = monthKey(month);
  const current = listFor(state.groceries, month);
  const onList = new Set(current.map((g) => g.normalisedName));
  const removed = new Set(state.groceryRemoved?.[mk] ?? []);
  let order = current.reduce((m, i) => Math.max(m, i.sortOrder), -1) + 1;
  const added: GroceryItem[] = [];
  const add = (key: string, name: string, quantity: number, source: GroceryItem['source']) => {
    if (!key || onList.has(key) || removed.has(key)) return;
    onList.add(key);
    added.push({ id: newId(), name, normalisedName: key, quantity, source, isTicked: false, monthKey: mk, isStaple: false, addedAt: now.toISOString(), sortOrder: order++ });
  };
  for (const s of staples(state.groceries)) add(s.normalisedName, s.name, s.quantity, 'staple');
  for (const s of suggestions(state.expenses, now)) add(s.key, s.name, s.quantity, 'receipt');
  return added.length ? { ...state, groceries: [...state.groceries, ...added] } : state;
}

/** Takes an item off this month's list and remembers not to add it back automatically. */
export function removeFromList(state: AppState, id: string): AppState {
  const item = state.groceries.find((g) => g.id === id);
  if (!item || !item.monthKey) return state;
  const removed = state.groceryRemoved?.[item.monthKey] ?? [];
  return {
    ...state,
    groceries: state.groceries.filter((g) => g.id !== id),
    groceryRemoved: { ...state.groceryRemoved, [item.monthKey]: [...new Set([...removed, item.normalisedName])] },
  };
}

/** Puts a removed item back; the next sync adds it again. */
export function putBack(state: AppState, month: Month, key: string): AppState {
  const mk = monthKey(month);
  return { ...state, groceryRemoved: { ...state.groceryRemoved, [mk]: (state.groceryRemoved?.[mk] ?? []).filter((k) => k !== key) } };
}

export function setQuantity(state: AppState, id: string, quantity: number): AppState {
  const q = Math.min(Math.max(Math.round(quantity), 1), 99);
  return { ...state, groceries: state.groceries.map((g) => (g.id === id ? { ...g, quantity: q } : g)) };
}

/** Pins an item so it goes on every month's list ("Always on my list"), or unpins it. */
export function togglePin(state: AppState, item: GroceryItem): AppState {
  const pinned = staples(state.groceries).find((s) => s.normalisedName === item.normalisedName);
  if (pinned) return { ...state, groceries: state.groceries.filter((g) => g.id !== pinned.id) };
  const staple: GroceryItem = { ...item, id: newId(), source: 'staple', isTicked: false, monthKey: null, isStaple: true, sortOrder: 0 };
  return { ...state, groceries: [...state.groceries, staple] };
}

export type PriceInfo = { usualPence: number; cheapestPence: number; cheapestShop: string | null; times: number };

/** What you usually pay for an item (median), and the cheapest you've paid and where. */
export function priceInfo(lines: GroceryLine[], key: string): PriceInfo | null {
  const mine = lines.filter((l) => l.key === key);
  if (!mine.length) return null;
  const prices = mine.map((l) => l.unitPence).sort((a, b) => a - b);
  const mid = prices.length >> 1;
  const usual = prices.length % 2 ? prices[mid] : Math.round((prices[mid - 1] + prices[mid]) / 2);
  const cheapest = mine.reduce((a, b) => (b.unitPence < a.unitPence ? b : a));
  return { usualPence: usual, cheapestPence: cheapest.unitPence, cheapestShop: cheapest.shop, times: mine.length };
}

/** Price for one used in the budget: the user's own pick first, then what they usually paid. */
export function itemPrice(item: GroceryItem, lines: GroceryLine[]): { pence: number; shop: string | null; from: 'planned' | 'history' } | null {
  if (item.plannedPence && item.plannedPence > 0) return { pence: item.plannedPence, shop: item.plannedShop ?? null, from: 'planned' };
  const p = priceInfo(lines, item.normalisedName);
  return p ? { pence: p.usualPence, shop: null, from: 'history' } : null;
}

/** Estimated budget for the items still to buy (ticked items are bought, so they drop out). */
export function estimateList(items: GroceryItem[], lines: GroceryLine[]): { pence: number; unpriced: number } {
  let pence = 0, unpriced = 0;
  for (const i of items) {
    if (i.isTicked) continue;
    const p = itemPrice(i, lines);
    if (p) pence += p.pence * i.quantity; else unpriced++;
  }
  return { pence, unpriced };
}

/** Sets (or clears, with null) the price for one and the planned shop of a list item. */
export function setPlannedPrice(state: AppState, id: string, pence: number | null, shop: string | null): AppState {
  const ok = pence !== null && Number.isInteger(pence) && pence > 0 && pence <= 100000;
  return { ...state, groceries: state.groceries.map((g) => (g.id === id ? { ...g, plannedPence: ok ? pence : null, plannedShop: ok ? shop : null } : g)) };
}

export type NewListItem = { name: string; quantity: number; pence: number | null; shop: string | null };

/** Adds an item from the add form with its quantity and, if known, its price and shop. */
export function addListItem(state: AppState, input: NewListItem, month: Month, now: Date): AppState {
  const key = normaliseItemName(input.name);
  if (!key) return state;
  const quantity = Math.min(Math.max(Math.round(input.quantity) || 1, 1), 99);
  const mk = monthKey(month);
  const existing = state.groceries.find((g) => g.monthKey === mk && g.normalisedName === key);
  let next: AppState;
  let id: string;
  if (existing) {
    id = existing.id;
    next = { ...state, groceries: state.groceries.map((g) => (g.id === id ? { ...g, isTicked: false, quantity } : g)) };
  } else {
    next = addItem(state, input.name, 'manual', month, now);
    const added = next.groceries.find((g) => g.monthKey === mk && g.normalisedName === key);
    if (!added) return state;
    id = added.id;
    next = setQuantity(next, id, quantity);
  }
  const removed = next.groceryRemoved?.[mk];
  if (removed?.includes(key)) next = putBack(next, month, key);
  return input.pence ? setPlannedPrice(next, id, input.pence, input.shop) : next;
}

export type HistoryFilter = { month?: Month | null; text?: string; shop?: string | null };

/** "What I've bought": grocery lines filtered by month, item and shop. */
export function groceryHistory(lines: GroceryLine[], f: HistoryFilter): GroceryLine[] {
  const prefix = f.month ? `${monthKey(f.month)}-` : '';
  const words = (f.text ?? '').toLowerCase().split(/\s+/).filter(Boolean);
  return lines.filter((l) =>
    l.day.startsWith(prefix) &&
    (!f.shop || l.shop === f.shop) &&
    words.every((w) => l.name.toLowerCase().includes(w)));
}

/** Shops that appear in the history, most used first. */
export function shopsIn(lines: GroceryLine[]): string[] {
  const n = new Map<string, number>();
  for (const l of lines) if (l.shop) n.set(l.shop, (n.get(l.shop) ?? 0) + 1);
  return [...n.entries()].sort((a, b) => b[1] - a[1]).map(([s]) => s);
}

/** The items taken off a month's list, with a readable name for each (from the receipts or an earlier list). */
export function removedItems(state: AppState, month: Month, lines: GroceryLine[]): { key: string; name: string }[] {
  const keys = state.groceryRemoved?.[monthKey(month)] ?? [];
  return keys.map((key) => ({
    key,
    name: lines.find((l) => l.key === key)?.name ?? state.groceries.find((g) => g.normalisedName === key)?.name ?? key,
  }));
}
