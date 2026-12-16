import { normaliseItemName } from './grocery';
import { Expense } from './types';
import { personalOnly } from './work';

export type PriceSuggestion = {
  pricePence: number;
  /** Where the figure comes from, shown to the user. */
  basis: 'yourLastPurchase' | 'yourUsualPrice' | 'otherShoppers' | 'web';
  shop: string | null;
  /** Number of prices behind it. */
  reports: number;
};

/** Suggests what an item probably cost. Community and web sources slot in behind this later. */
export interface PriceService {
  suggest(itemName: string, shop: string | null): Promise<PriceSuggestion | null>;
}

const median = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2); };

/** From the user's own history: the last price at this shop, else their usual price anywhere. */
export function suggestFromHistory(expenses: Expense[], itemName: string, shop: string | null): PriceSuggestion | null {
  const key = normaliseItemName(itemName);
  if (!key) return null;
  const seen: { pence: number; shop: string | null; at: string }[] = [];
  for (const e of expenses) for (const i of e.items) {
    if (i.normalisedName === key && i.pricePence > 0) seen.push({ pence: Math.round(i.pricePence / Math.max(i.quantity, 1)), shop: e.merchant, at: e.occurredAt });
  }
  if (!seen.length) return null;
  const atShop = shop ? seen.filter((s) => s.shop?.toLowerCase() === shop.toLowerCase()).sort((a, b) => b.at.localeCompare(a.at)) : [];
  if (atShop.length) return { pricePence: atShop[0].pence, basis: 'yourLastPurchase', shop: atShop[0].shop, reports: atShop.length };
  return { pricePence: median(seen.map((s) => s.pence)), basis: 'yourUsualPrice', shop: null, reports: seen.length };
}

/** Shared prices are only shown with enough reports from different people in the last 30 days. */
export const MIN_SHARED_REPORTS = 3;
export const SHARED_WINDOW_DAYS = 30;

export function sharedPriceIsShowable(reporters: number, newest: Date, now: Date): boolean {
  return reporters >= MIN_SHARED_REPORTS && now.getTime() - newest.getTime() <= SHARED_WINDOW_DAYS * 86_400_000;
}

export class LocalPriceService implements PriceService {
  constructor(private readonly expenses: () => Expense[]) {}
  async suggest(itemName: string, shop: string | null) { return suggestFromHistory(this.expenses(), itemName, shop); }
}

/**
 * A key for comparing the same product between shops: brand, product and size, lower case,
 * with sizes written one way ("1.5 Litre" and "1.5l" both become "1.5l"). Size is kept, because
 * 500ml and 6 x 1.5L of the same water are different buys.
 */
export function productKey(name: string): string {
  const k = name
    .toLowerCase()
    .replace(/(\d)\s*(litres?|liters?|ltr|l)\b/g, '$1l')
    .replace(/(\d)\s*(millilitres?|ml)\b/g, '$1ml')
    .replace(/(\d)\s*(kilograms?|kilos?|kg)\b/g, '$1kg')
    .replace(/(\d)\s*(grams?|g)\b/g, '$1g')
    .replace(/(\d)\s*[x×]\s*(\d)/g, '$1x$2')
    .replace(/[^\p{L}\p{N}.]+/gu, ' ')
    .replace(/(^|\s)\.|\.(\s|$)/g, ' ')
    .split(' ').filter(Boolean).join(' ');
  return k.length >= 2 ? k.slice(0, 80) : '';
}

/** One shop's usual price for a product, from at least 3 people in the last 30 days (the server enforces this). */
export type SharedPrice = { chain: string; reports: number; usualPence: number };

export type CheaperTip = { productKey: string; itemName: string; paidPence: number; paidAt: string | null; chain: string; usualPence: number; savingPence: number; reports: number };

/** Worth mentioning only when it saves at least 10% and at least 20p. */
export function cheaperElsewhere(
  item: { productKey: string; itemName: string; unitPence: number; shop: string | null },
  shared: SharedPrice[],
): CheaperTip | null {
  const best = shared
    .filter((p) => p.reports >= MIN_SHARED_REPORTS && p.chain.toLowerCase() !== (item.shop ?? '').toLowerCase())
    .sort((a, b) => a.usualPence - b.usualPence)[0];
  if (!best) return null;
  const saving = item.unitPence - best.usualPence;
  if (saving < 20 || saving < item.unitPence * 0.1) return null;
  return { productKey: item.productKey, itemName: item.itemName, paidPence: item.unitPence, paidAt: item.shop, chain: best.chain, usualPence: best.usualPence, savingPence: saving, reports: best.reports };
}

/** The user's recent buys worth checking for a cheaper shop: the latest price per product, newest first. */
export function recentProducts(expenses: Expense[], now: Date, days = 30, limit = 10): { productKey: string; itemName: string; unitPence: number; shop: string | null }[] {
  const since = now.getTime() - days * 86_400_000;
  const seen = new Map<string, { productKey: string; itemName: string; unitPence: number; shop: string | null; at: string }>();
  for (const e of personalOnly(expenses)) {
    if (Date.parse(e.occurredAt) < since) continue;
    for (const i of e.items) {
      if (!i.productKey || i.pricePence <= 0) continue;
      const prev = seen.get(i.productKey);
      if (prev && prev.at >= e.occurredAt) continue;
      seen.set(i.productKey, { productKey: i.productKey, itemName: i.name, unitPence: Math.round(i.pricePence / Math.max(i.quantity, 1)), shop: e.merchant, at: e.occurredAt });
    }
  }
  return [...seen.values()].sort((a, b) => b.at.localeCompare(a.at)).slice(0, limit).map(({ at: _at, ...rest }) => rest);
}

/** One product other students bought, with its usual price at each shop, cheapest first. */
export type SharedProduct = { itemKey: string; itemName: string; shops: { chain: string; reports: number; usualPence: number }[] };

/** Turns price_search rows into products. Anything malformed is dropped. */
export function productsFromSearch(rows: unknown): SharedProduct[] {
  if (!Array.isArray(rows)) return [];
  const out = new Map<string, SharedProduct>();
  for (const r of rows as Record<string, unknown>[]) {
    if (typeof r?.item_key !== 'string' || typeof r?.item_name !== 'string' || typeof r?.chain !== 'string'
      || typeof r?.reports !== 'number' || typeof r?.usual_pence !== 'number' || r.reports < 3 || r.usual_pence <= 0) continue;
    const p = out.get(r.item_key) ?? { itemKey: r.item_key, itemName: r.item_name, shops: [] };
    p.shops.push({ chain: r.chain, reports: r.reports, usualPence: r.usual_pence });
    out.set(r.item_key, p);
  }
  return [...out.values()].map((p) => ({ ...p, shops: [...p.shops].sort((a, b) => a.usualPence - b.usualPence) }));
}
