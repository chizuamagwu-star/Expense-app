// What goes into a claim's exports: Excel rows, the photo file names in the claim pack, and the values
// for a school's or company's own claim form. Personal items are never named anywhere.
import { merchantName } from './breakdown';
import { format, money } from './money';
import { dayKey } from './month';
import { FormSource } from './types';
import { Claim, claimVat, claimVatTotal } from './work';
import { vatNumberCell } from './vat';

const gbp = (p: number) => format(money(p));
const day = (iso: string) => dayKey(new Date(iso));
const ukDate = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

export type ClaimRow = { date: string; shop: string; category: string; what: string; claimedPence: number; vatPence: number; vatNumber: string; receiptPence: number; personalPence: number; photos: string[] };

/** File-safe text: no slashes or odd characters, so every system accepts the name. */
const safe = (s: string) => s.replace(/[\\/:*?"<>|#%]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);

/** One row per receipt, in date order, with the names its photos have in the claim pack. */
export function claimRows(c: Claim, photoCounts: Record<string, number>): ClaimRow[] {
  return c.lines.map((l) => {
    const e = l.expense;
    const base = `${day(e.occurredAt)} ${safe(merchantName(e))} ${gbp(l.workPence)}`;
    const n = photoCounts[e.id] ?? 0;
    return {
      date: day(e.occurredAt), shop: merchantName(e), category: e.category ?? 'Other',
      what: l.workItems.length ? l.workItems.map((i) => `${i.quantity > 1 ? `${i.quantity} × ` : ''}${i.product ?? i.name}`).join(', ') : e.category ?? 'Purchase',
      claimedPence: l.workPence, vatPence: claimVat(l), vatNumber: vatNumberCell(e), receiptPence: e.amountPence, personalPence: l.personalPence,
      photos: Array.from({ length: n }, (_, k) => `${base}${n > 1 ? ` (${k + 1} of ${n})` : ''}`),
    };
  });
}

/** A name for the files of a claim: "Expense claim - Leeds conference - 2026-12-09". */
export const claimFileName = (c: Claim) => `Expense claim - ${safe(c.name) || 'claim'} - ${c.to}`;

export const FORM_SOURCES: { key: FormSource; label: string }[] = [
  { key: 'none', label: 'Leave empty' },
  { key: 'name', label: 'Your name' },
  { key: 'claim', label: 'What the claim is for' },
  { key: 'payer', label: 'Who pays you back' },
  { key: 'total', label: 'Total to pay back' },
  { key: 'vat', label: 'VAT included' },
  { key: 'from', label: 'First date' },
  { key: 'to', label: 'Last date' },
  { key: 'today', label: 'Today’s date' },
  { key: 'count', label: 'Number of receipts' },
  { key: 'list', label: 'List of purchases' },
];

/** What a form box gets for this claim. */
export function formValue(source: FormSource, c: Claim, name: string, today: Date): string {
  switch (source) {
    case 'name': return name;
    case 'claim': return c.name;
    case 'payer': return c.payer ?? '';
    case 'total': return gbp(c.totalPence);
    case 'vat': return claimVatTotal(c) ? gbp(claimVatTotal(c)) : '';
    case 'from': return ukDate(c.from);
    case 'to': return ukDate(c.to);
    case 'today': return ukDate(dayKey(today));
    case 'count': return String(c.lines.length);
    case 'list': return c.lines.map((l) => `${ukDate(day(l.expense.occurredAt))} ${merchantName(l.expense)} ${gbp(l.workPence)}`).join('\n');
    default: return '';
  }
}

/** A first guess at what each box is for, from its name in the PDF ("Claimant name", "Total amount", …). */
export function guessSource(field: string): FormSource {
  const f = field.toLowerCase();
  if (/name|claimant|employee|student/.test(f) && !/(cost|budget|account|dept|department|supervisor|manager|approver)/.test(f)) return 'name';
  if (/total|amount|sum/.test(f)) return 'total';
  if (/vat|tax/.test(f)) return 'vat';
  if (/purpose|reason|description|event|trip|claim\s*for/.test(f)) return 'claim';
  if (/from|start/.test(f)) return 'from';
  if (/\bto\b|end|until/.test(f)) return 'to';
  if (/date|signed/.test(f)) return 'today';
  if (/receipts|number|no\.? of/.test(f)) return 'count';
  if (/details|items|expenses|list/.test(f)) return 'list';
  return 'none';
}
