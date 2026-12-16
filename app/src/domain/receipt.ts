import { MerchantDictionary, ukMerchants } from './merchants';
import { parseFlexibleAmount } from './quickAdd';
import { Adjustment, LineKind } from './receiptLines';

export type ParsedLine = {
  name: string; pricePence: number; quantity: number;
  /** Standard name with brand and size, from the photo reader. */ product?: string;
  /** What kind of line the reader saw; gone once lines are folded into items. */ kind?: LineKind;
  /** Money off this item from its own discount lines (positive), and its price before them. */ offPence?: number; shelfPence?: number;
};
export type ParsedReceipt = {
  merchant: string | null;
  merchantRaw: string | null;
  totalPence: number | null;
  date: string | null; // YYYY-MM-DD
  items: ParsedLine[];
  /** Bill-wide discounts (negative) and charges, already shared into the item prices. */
  adjustments?: Adjustment[];
  /** VAT shown on the receipt; already included in the prices. */
  vatPence?: number | null;
  /** The shop's VAT registration number; null if the reader looked and none was printed. */
  vatNumber?: string | null;
  /** Where a taxi, train or flight went, if the receipt or ticket shows it. */
  journey?: Journey;
};
export type Journey = { from: string | null; to: string | null; returnTrip: boolean };

const TOTAL = /\b(total|balance\s+due|amount\s+due|to\s+pay|grand\s+total)\b/i;
const NOT_ITEM = /\b(sub\s*-?total|total|balance|change|cash|card|visa|mastercard|amex|contactless|debit|credit|vat|tax|tendered|paid|savings?\s+total|points|clubcard\s+points|nectar|auth|merchant|terminal|aid|pan|tel|www|thank|receipt|items?\s+sold)\b/i;
const PRICE_AT_END = /(-?£?\s?\d{1,4}[.,]\d{2})\s*(-|[A-Z])?\s*$/;
const MULTI = /^(\d{1,2})\s*[x@]\s*/i;

function amountOf(token: string): number | null {
  const parsed = parseFlexibleAmount(token.replace(/\s/g, ''));
  return parsed ? parsed.pence : null;
}

function dateOf(text: string): string | null {
  const m = /\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})\b/.exec(text);
  if (!m) return null;
  const day = +m[1], month = +m[2];
  let year = +m[3];
  if (year < 100) year += 2000;
  if (day < 1 || day > 31 || month < 1 || month > 12) return null;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** Reads the text of a photographed receipt (from OCR) into shop, total, date and lines. */
export function parseReceiptText(text: string, dictionary: MerchantDictionary = ukMerchants): ParsedReceipt {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  let merchant: string | null = null, merchantRaw: string | null = null;
  for (const line of lines.slice(0, 6)) {
    const match = dictionary.match(line);
    if (match) { merchant = match.name; merchantRaw = line; break; }
  }
  if (!merchantRaw && lines.length) merchantRaw = lines[0];

  let totalPence: number | null = null, date: string | null = null;
  const items: ParsedLine[] = [];
  for (const line of lines) {
    date ??= dateOf(line);
    const priceMatch = PRICE_AT_END.exec(line);
    if (!priceMatch) continue;
    let pence = amountOf(priceMatch[1]);
    if (pence === null) continue;
    if (TOTAL.test(line) && !/sub\s*-?total/i.test(line) && !/saving/i.test(line)) {
      if (totalPence === null) totalPence = pence;
      continue;
    }
    if (NOT_ITEM.test(line)) continue;
    if (priceMatch[2] === '-') pence = -Math.abs(pence);
    let name = line.slice(0, priceMatch.index).replace(/[£\s]+$/, '').trim();
    let quantity = 1;
    const multi = MULTI.exec(name);
    if (multi) { quantity = +multi[1]; name = name.slice(multi[0].length); }
    name = name.replace(/\s+\d{1,4}[.,]\d{2}$/, '').trim(); // unit price before the line price
    if (!/[a-z]/i.test(name)) continue;
    items.push({ name, pricePence: pence, quantity });
  }
  if (totalPence === null && items.length) totalPence = items.reduce((t, i) => t + i.pricePence, 0);
  return { merchant, merchantRaw, totalPence, date, items };
}

/** A photo of a card machine or till screen: just the amount to pay. */
export function parseTillScreenText(text: string): number | null {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const amounts = (line: string) => [...line.matchAll(/£?\s?\d{1,5}[.,]\d{2}/g)].map((m) => amountOf(m[0])).filter((p): p is number => p !== null && p > 0);
  for (let i = 0; i < lines.length; i++) {
    if (TOTAL.test(lines[i]) || /\b(amount|pay|due)\b/i.test(lines[i])) {
      const here = amounts(lines[i]);
      if (here.length) return here[here.length - 1];
      const next = lines[i + 1] ? amounts(lines[i + 1]) : [];
      if (next.length) return next[0];
    }
  }
  const all = lines.flatMap(amounts);
  return all.length ? Math.max(...all) : null;
}

export type ReceiptCheck = { itemsPence: number; differencePence: number; addsUp: boolean };

/** Compares the item lines with the total, so the app can flag a line the photo reader may have missed or misread. */
export function checkReceipt(items: ParsedLine[], totalPence: number | null): ReceiptCheck | null {
  if (!items.length || totalPence === null) return null;
  const itemsPence = items.reduce((sum, i) => sum + i.pricePence, 0);
  const differencePence = totalPence - itemsPence;
  return { itemsPence, differencePence, addsUp: Math.abs(differencePence) <= 1 };
}

/** Returns a copy of the receipt with one line changed. A blank name or a zero price removes the line. */
export function editLine(receipt: ParsedReceipt, index: number, line: ParsedLine): ParsedReceipt {
  const keep = line.name.trim() !== '' && line.pricePence !== 0;
  const items = receipt.items.flatMap((old, n) => (n !== index ? [old] : keep ? [{ ...line, name: line.name.trim() }] : []));
  return { ...receipt, items };
}
