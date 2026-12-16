import { MerchantDictionary, ukMerchants } from './merchants';
import { ParsedReceipt } from './receipt';
import { foldLines, lineKindOf } from './receiptLines';
import { cleanVatNumber } from './vat';

export type PhotoKind = 'receipt' | 'till-screen' | 'item-photo';

/** What the server's AI read from a photo, checked and tidied. */
export type PhotoReading = {
  kind: PhotoKind;
  readable: boolean;
  receipt: ParsedReceipt | null;
  amountPence: number | null;
  itemName: string | null;
};

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);
const text = (v: unknown, max = 80): string | null => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
const isoDate = (v: unknown): string | null => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? v : null);
const MAX_PENCE = 1_000_000; // £10,000: anything bigger is a misread

/** Turns the server's answer into something the app can trust. Returns null for anything malformed. */
export function readingFromServer(json: unknown, dictionary: MerchantDictionary = ukMerchants): PhotoReading | null {
  if (!json || typeof json !== 'object') return null;
  const { kind, reading } = json as { kind?: unknown; reading?: Record<string, unknown> };
  if (kind !== 'receipt' && kind !== 'till-screen' && kind !== 'item-photo') return null;
  if (!reading || typeof reading !== 'object' || typeof reading.readable !== 'boolean') return null;

  const total = isInt(reading.total_pence) && reading.total_pence > 0 && reading.total_pence <= MAX_PENCE ? reading.total_pence : null;
  const merchantRaw = text(reading.merchant, 60);
  const lines = (Array.isArray(reading.items) ? reading.items : [])
    .map((i: Record<string, unknown>) => ({
      name: text(i?.name),
      pricePence: isInt(i?.price_pence) && Math.abs(i.price_pence) <= MAX_PENCE ? i.price_pence : null,
      quantity: isInt(i?.quantity) && i.quantity >= 1 && i.quantity <= 99 ? i.quantity : 1,
      product: text(i?.product) ?? undefined,
      kind: i?.kind,
    }))
    .filter((i): i is { name: string; pricePence: number; quantity: number; product: string | undefined; kind: unknown } => i.name !== null && i.pricePence !== null && i.pricePence !== 0)
    .map(({ product, kind, ...rest }) => ({ ...rest, kind: lineKindOf(rest.name, rest.pricePence, kind), ...(product ? { product } : {}) }));
  // Discounts join their items; bill-wide discounts and charges are shared across them.
  const folded = foldLines(lines);
  const items = folded.items;
  const vat = isInt(reading.vat_pence) && reading.vat_pence > 0 && reading.vat_pence <= MAX_PENCE ? reading.vat_pence : null;

  const j = reading.journey as Record<string, unknown> | null | undefined;
  const journey = j && typeof j === 'object' && (text(j.from) || text(j.to))
    ? { from: text(j.from, 60), to: text(j.to, 60), returnTrip: j.return_trip === true } : null;

  if (!reading.readable) return { kind, readable: false, receipt: null, amountPence: null, itemName: null };

  if (kind === 'receipt') {
    const receipt: ParsedReceipt = {
      merchant: merchantRaw ? dictionary.match(merchantRaw)?.name ?? null : null,
      merchantRaw,
      totalPence: total ?? (items.length ? items.reduce((t, i) => t + i.pricePence, 0) : null),
      date: isoDate(reading.date),
      items,
      ...(folded.adjustments.length ? { adjustments: folded.adjustments } : {}),
      ...(vat ? { vatPence: vat } : {}),
      // Older servers don't send vat_number at all: then it stays unknown rather than "none printed".
      ...('vat_number' in reading ? { vatNumber: cleanVatNumber(reading.vat_number) } : {}),
      ...(journey ? { journey } : {}),
    };
    return { kind, readable: true, receipt, amountPence: receipt.totalPence, itemName: null };
  }
  if (kind === 'till-screen') {
    const merchant = merchantRaw ? dictionary.match(merchantRaw)?.name ?? merchantRaw : null;
    return { kind, readable: true, receipt: merchant ? { merchant, merchantRaw, totalPence: total, date: null, items: [] } : null, amountPence: total, itemName: null };
  }
  return { kind, readable: true, receipt: null, amountPence: total, itemName: text(reading.item_name) };
}
