import { productKey } from './prices';
import { guessItemCategory } from './itemCategories';
import { cleanMerchantName, MerchantDictionary, ukMerchants } from './merchants';
import { normaliseItemName } from './grocery';
import { ParsedReceipt } from './receipt';
import { Category, Expense, LineItem, MerchantRule, newId, OTHER, Source } from './types';

export type ManualInput = {
  /** What was bought, e.g. "Oat milk" or "Haircut". */
  what: string;
  pricePence: number;
  /** Where, e.g. "Lidl Peckham". Optional. */
  where?: string;
  occurredAt: Date;
  source?: Source;
  isWork?: boolean;
};

function shopAndCategory(where: string | undefined, rules: MerchantRule[], dictionary: MerchantDictionary) {
  const raw = where?.trim() ?? '';
  const match = raw ? dictionary.match(raw) : null;
  const merchant = match?.name ?? (raw ? cleanMerchantName(raw) : null);
  const rule = merchant ? rules.find((r) => r.merchant === merchant) : undefined;
  return { raw, merchant, category: rule?.category ?? match?.category ?? null, isWork: rule?.isWork ?? false };
}

function line(name: string, pricePence: number, quantity = 1, product?: string): LineItem {
  const key = productKey(product ?? name);
  return { id: newId(), name, normalisedName: normaliseItemName(name), ...(key ? { productKey: key } : {}), ...(product ? { product } : {}), pricePence, quantity, category: guessItemCategory(name) };
}

/** "Oat milk, £1.40, Lidl" typed in later, or an item photo with the price filled in. */
export function manualExpense(input: ManualInput, rules: MerchantRule[] = [], dictionary = ukMerchants): Expense {
  const shop = shopAndCategory(input.where, rules, dictionary);
  const item = line(input.what.trim(), input.pricePence);
  const category: Category = item.category ?? shop.category ?? OTHER;
  const confident = item.category !== null || shop.category !== null;
  return {
    id: newId(), amountPence: input.pricePence, currency: 'GBP', occurredAt: input.occurredAt.toISOString(),
    merchant: shop.merchant, merchantRaw: shop.raw || input.what.trim(), category,
    isWork: input.isWork ?? shop.isWork, status: 'confirmed', confidence: confident ? 1 : 0.5,
    note: input.what.trim() || null, source: input.source ?? 'manual',
    items: input.what.trim() ? [{ ...item, category: item.category ?? (shop.category ? null : category) }] : [],
    createdAt: new Date().toISOString(),
  };
}

/** A scanned receipt, after the user has checked it. */
export function receiptExpense(receipt: ParsedReceipt, occurredAt: Date, rules: MerchantRule[] = [], dictionary = ukMerchants): Expense {
  const shop = shopAndCategory(receipt.merchant ?? receipt.merchantRaw ?? undefined, rules, dictionary);
  const items = receipt.items.map((i) => ({ ...line(i.name, i.pricePence, i.quantity, i.product), ...(i.offPence ? { offPence: i.offPence } : {}), ...(i.shelfPence && i.shelfPence !== i.pricePence ? { shelfPence: i.shelfPence } : {}) }));
  const total = receipt.totalPence ?? items.reduce((t, i) => t + i.pricePence, 0);
  return {
    id: newId(), amountPence: total, currency: 'GBP', occurredAt: occurredAt.toISOString(),
    merchant: shop.merchant, merchantRaw: receipt.merchantRaw ?? '', category: shop.category ?? OTHER,
    isWork: shop.isWork, status: shop.category ? 'confirmed' : 'needsReview', confidence: shop.category ? 0.9 : 0.4,
    note: null, source: 'receipt', items, createdAt: new Date().toISOString(),
    ...(receipt.adjustments?.length ? { adjustments: receipt.adjustments } : {}),
    ...(receipt.vatPence ? { vatPence: receipt.vatPence } : {}),
    ...(receipt.vatNumber !== undefined ? { vatNumber: receipt.vatNumber } : {}),
  };
}
