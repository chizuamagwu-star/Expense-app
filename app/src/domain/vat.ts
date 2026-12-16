// VAT numbers on receipts. HMRC only lets an organisation reclaim VAT with a VAT receipt that shows the supplier's
// VAT registration number, so the app reads it off the photo and flags work receipts that don't show one.
import { Expense } from './types';

/**
 * Tidies a VAT number read off a receipt. UK numbers become "GB123456789" (9 digits, or 12 for a branch);
 * EU, Swiss and Norwegian ones (a receipt abroad) are kept as printed without spaces. Returns null for anything that isn't one.
 */
export function cleanVatNumber(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const s = raw.toUpperCase().replace(/VAT\s*(REG(ISTRATION)?\.?)?\s*(NO\.?|NUMBER)?[:.]?/g, '').replace(/[\s.-]/g, '');
  const uk = /^(GB|XI)?(\d{9}|\d{12})$/.exec(s);
  if (uk) return `${uk[1] ?? 'GB'}${uk[2]}`;
  if (/^(AT|BE|BG|CY|CZ|DE|DK|EE|EL|ES|FI|FR|HR|HU|IE|IT|LT|LU|LV|MT|NL|PL|PT|RO|SE|SI|SK|CHE|NO)[0-9A-Z]{8,12}$/.test(s) && /\d{6}/.test(s)) return s;
  return null;
}

/** "GB123456789" → "GB 123 4567 89", the way HMRC prints it. */
export function showVatNumber(v: string): string {
  const m = /^(GB|XI)(\d{3})(\d{4})(\d{2})(\d{3})?$/.exec(v);
  return m ? [m[1], m[2], m[3], m[4], m[5]].filter(Boolean).join(' ') : v;
}

/**
 * A receipt the reader checked and found no VAT number on. Only receipts read since the app started looking
 * (vatNumber is null, not missing) count, so older purchases are never flagged by mistake.
 */
export const noVatNumber = (e: Expense): boolean => e.source === 'receipt' && e.vatNumber === null && e.amountPence > 0;

export const NO_VAT_TEXT = 'No VAT number on the receipt, so the VAT can’t be reclaimed';

/** The supplier VAT number for a spreadsheet cell: the number, "None on receipt", or empty if not known. */
export const vatNumberCell = (e: Expense): string => (e.vatNumber ? showVatNumber(e.vatNumber) : noVatNumber(e) ? 'None on receipt' : '');
