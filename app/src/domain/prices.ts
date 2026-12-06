import { normaliseItemName } from './grocery';
import { Expense } from './types';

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
