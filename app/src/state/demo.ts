import { manualExpense, receiptExpense } from '@/domain/manualEntry';
import { parseReceiptText } from '@/domain/receipt';
import { addItem, addStaple } from '@/domain/grocery';
import { setOverallLimit } from '@/domain/limit';
import { monthOf } from '@/domain/month';
import { AppState, emptyState } from '@/domain/types';

/** Sample month for the preview, so every screen has something to show. */
export function demoState(now = new Date()): AppState {
  const m = monthOf(now);
  const day = (d: number, h = 12) => new Date(Date.UTC(m.year, m.month - 1, Math.min(d, 28), h));
  let s = emptyState();
  const add = (what: string, pence: number, where: string, d: number) =>
    (s = { ...s, expenses: [...s.expenses, manualExpense({ what, pricePence: pence, where, occurredAt: day(d) })] });
  const receipt = receiptExpense(parseReceiptText(
    'TESCO\nWARBURTONS TOASTIE £1.45\nSEMI SKIMMED MILK 2PT £1.35\nBANANAS LOOSE £0.98\nPARACETAMOL 16S £0.39\nHEAD & SHOULDERS SHAMPOO £4.50\nCHICKEN BREAST 650G £5.25\nTOTAL £13.92'), day(2));
  s = { ...s, expenses: [receipt] };
  add('Weekly shop', 4620, 'Lidl', 3);
  add('Top up', 4000, 'TfL', 1);
  add('Coffee', 340, 'Pret A Manger', 4);
  add('Dinner', 2850, 'Wagamama', 5);
  add('Uber home', 1460, 'Uber', 5);
  add('Phone bill', 1500, 'Giffgaff', 1);
  add('Vegetables', 760, 'Sainsbury’s', 6);
  add('Cinema', 1250, 'Odeon', 6);
  s = setOverallLimit(s, m, 120000, now);
  for (const st of ['Bread', 'Milk', 'Eggs', 'Rice']) s = addStaple(s, st);
  for (const it of ['Oat milk', '2 tins of tomatoes', 'Washing up liquid']) s = addItem(s, it, 'manual', m, now);
  return s;
}
