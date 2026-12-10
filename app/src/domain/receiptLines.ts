/**
 * Receipts have more lines than things you bought: money off an item, money off the whole bill, extra charges
 * (service, bags, delivery, tax added abroad) and refunds. This turns them into items you actually paid for:
 * a discount joins the item above it, and bill-wide discounts and charges are shared across items by price,
 * so Work | Mine stays fair and the items still add up to the total.
 */
export type LineKind = 'item' | 'discount' | 'billDiscount' | 'charge' | 'refund';
/** A bill-wide discount (negative) or charge (positive), kept to show what the item prices include. */
export type Adjustment = { name: string; pence: number };

export type FoldableLine = {
  name: string;
  pricePence: number;
  kind?: LineKind;
  /** Money taken off this item by its own discount lines, in pence (positive). */
  offPence?: number;
  /** The line's price before any discount: the shelf price, used when sharing prices with other students. */
  shelfPence?: number;
};

const BILL_OFF = /\b(student|staff|voucher|coupon|promo|code|points?|reward|loyalty\s+off|bill|total\s+discount|\d+\s*%\s*off)\b/i;
const OFF = /\b(discount|saving|saved|off|price|clubcard|nectar|multi\s*buy|meal\s+deal|offer|reduced|promotion|deal|rewards?|coupon|voucher)\b/i;
const CHARGE = /\b(service|tip|gratuity|bag|carrier|delivery|surcharge|fee|deposit|sales\s+tax|tax|vat\s+added|cover\s+charge)\b/i;
const REFUND = /\b(refund|return(ed)?)\b/i;

/** What a line is, from the photo reader's label if it gave one, otherwise from its name and sign. */
export function lineKindOf(name: string, pence: number, given?: unknown): LineKind {
  if (given === 'item' || given === 'discount' || given === 'billDiscount' || given === 'charge' || given === 'refund') return given;
  if (pence < 0) {
    if (REFUND.test(name)) return 'refund';
    if (BILL_OFF.test(name)) return 'billDiscount';
    return 'discount';
  }
  if (CHARGE.test(name) && !OFF.test(name)) return 'charge';
  return 'item';
}

/** Shares an amount across items by their price; any rounding penny goes to the biggest item. */
function share<T extends FoldableLine>(items: T[], pence: number): T[] {
  const base = items.map((i) => Math.max(i.pricePence, 0));
  const sum = base.reduce((t, p) => t + p, 0);
  if (!sum || !pence) return items;
  const parts = base.map((p) => Math.trunc((pence * p) / sum));
  const left = pence - parts.reduce((t, p) => t + p, 0);
  const biggest = base.indexOf(Math.max(...base));
  parts[biggest] += left;
  return items.map((i, n) => ({ ...i, pricePence: i.pricePence + parts[n] }));
}

/** Folds discounts into their items and shares bill-wide discounts and charges. Items keep everything else about them. */
export function foldLines<T extends FoldableLine>(lines: T[]): { items: T[]; adjustments: Adjustment[] } {
  const items: T[] = [];
  const adjustments: Adjustment[] = [];
  for (const raw of lines) {
    const kind = lineKindOf(raw.name, raw.pricePence, raw.kind);
    if (kind === 'item' || kind === 'refund') {
      const { kind: _drop, ...rest } = raw;
      items.push({ ...(rest as T), shelfPence: raw.shelfPence ?? raw.pricePence });
      continue;
    }
    if (kind === 'discount') {
      const target = [...items].reverse().find((i) => i.pricePence > 0);
      if (target) {
        const off = Math.min(-raw.pricePence, target.pricePence);
        Object.assign(target, { pricePence: target.pricePence - off, offPence: (target.offPence ?? 0) + off });
        if (off < -raw.pricePence) adjustments.push({ name: raw.name, pence: raw.pricePence + off });
        continue;
      }
      adjustments.push({ name: raw.name, pence: raw.pricePence });
      continue;
    }
    adjustments.push({ name: raw.name, pence: kind === 'billDiscount' ? -Math.abs(raw.pricePence) : Math.abs(raw.pricePence) });
  }
  const total = adjustments.reduce((t, a) => t + a.pence, 0);
  const bought = items.filter((i) => i.pricePence > 0);
  if (!total || !bought.length) return { items, adjustments: bought.length ? adjustments : [] };
  const shared = share(bought, total);
  let k = 0;
  return { items: items.map((i) => (i.pricePence > 0 ? shared[k++] : i)), adjustments };
}
