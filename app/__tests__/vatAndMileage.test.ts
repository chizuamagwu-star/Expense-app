import { addMileage } from '@/domain/claimSections';
import { mileagePay, mileageRateText, milesBefore, poundsPerMile, rateFor, reliefText, setPayerRate, taxYearStart } from '@/domain/mileage';
import { readingFromServer } from '@/domain/photoReading';
import { receiptExpense } from '@/domain/manualEntry';
import { cleanVatNumber, noVatNumber, showVatNumber, vatNumberCell } from '@/domain/vat';
import { flagsOf, FinanceClaim } from '@/domain/finance';
import { emptyState } from '@/domain/types';

const now = new Date('2026-12-16T10:00:00Z');

test('VAT numbers are tidied to GB123456789 and anything else is ignored', () => {
  expect(cleanVatNumber('VAT No: GB 123 4567 89')).toBe('GB123456789');
  expect(cleanVatNumber('123 4567 89')).toBe('GB123456789');
  expect(cleanVatNumber('GB123456789012')).toBe('GB123456789012');
  expect(cleanVatNumber('FR 12 345678901')).toBe('FR12345678901');
  expect(cleanVatNumber('Tel 020 7946 0000')).toBeNull();
  expect(cleanVatNumber(null)).toBeNull();
  expect(showVatNumber('GB123456789')).toBe('GB 123 4567 89');
});

test('the reader tells "no VAT number printed" apart from an older reading that never looked', () => {
  const base = { readable: true, merchant: 'PRET', total_pence: 450, date: '2026-12-08', items: [], item_name: null, vat_pence: 75, journey: null };
  const withNo = readingFromServer({ kind: 'receipt', reading: { ...base, vat_number: 'GB 123 4567 89' } })!;
  const none = readingFromServer({ kind: 'receipt', reading: { ...base, vat_number: null } })!;
  const old = readingFromServer({ kind: 'receipt', reading: base })!;
  expect(withNo.receipt!.vatNumber).toBe('GB123456789');
  expect(none.receipt!.vatNumber).toBeNull();
  expect(old.receipt!.vatNumber).toBeUndefined();
  const day = new Date('2026-12-08T12:00:00Z');
  expect(noVatNumber(receiptExpense(none.receipt!, day))).toBe(true);
  expect(noVatNumber(receiptExpense(old.receipt!, day))).toBe(false);
  expect(vatNumberCell(receiptExpense(withNo.receipt!, day))).toBe('GB 123 4567 89');
  expect(vatNumberCell(receiptExpense(none.receipt!, day))).toBe('None on receipt');
  expect(vatNumberCell(receiptExpense(old.receipt!, day))).toBe('');
});

test('finance sees a note for receipts with no VAT number', () => {
  const line = { day: '2026-12-08', shop: 'Pret', section: 'other', detail: null, items: [], claimedPence: 450, vatPence: 0, foreign: null, personalNote: null, hasPhoto: true };
  const f = { id: 'x', status: 'waiting', claim: { lines: [{ ...line, vatNumber: null }, { ...line, vatNumber: 'GB123456789' }, line], totalPence: 1350, vatPence: 0 } } as unknown as FinanceClaim;
  const flag = flagsOf(f).find((x) => x.title === 'No VAT number');
  expect(flag?.text).toMatch(/^1 receipt shows no supplier VAT number/);
  expect(flag?.tone).toBe('info');
});

test('the tax year starts on 6 April', () => {
  expect(taxYearStart('2026-04-05')).toBe('2025-04-06');
  expect(taxYearStart('2026-04-06')).toBe('2026-04-06');
  expect(taxYearStart('2027-01-10')).toBe('2026-04-06');
});

test('miles past 10,000 in a tax year are paid at 25p', () => {
  expect(mileagePay(0, 100, 55)).toEqual({ pence: 5500, firstMiles: 100, laterMiles: 0 });
  expect(mileagePay(9_980, 50, 55)).toEqual({ pence: 20 * 55 + 30 * 25, firstMiles: 20, laterMiles: 30 });
  expect(mileagePay(12_000, 10, 55).pence).toBe(250);
  // A payer paying less than 25p never pays more past 10,000.
  expect(mileagePay(12_000, 10, 20).pence).toBe(200);

  let s = addMileage(emptyState(), { tripId: null }, '2026-05-01', 'A', 'B', 9_990, false, now);
  s = addMileage(s, { tripId: null }, '2026-12-08', 'Leeds', 'York', 15, true, now);
  const e = s.expenses[1];
  expect(e.amountPence).toBe(10 * 55 + 20 * 25);
  expect(e.mileage).toEqual({ miles: 30, ratePence: 55, laterMiles: 20, laterRatePence: 25 });
  expect(mileageRateText(e.mileage!)).toBe('10 miles at 55p and 20 at 25p');
  expect(poundsPerMile(e.mileage!, e.amountPence)).toBeCloseTo(1050 / 30 / 100, 4);
  // Last tax year's miles don't count.
  const t = addMileage(emptyState(), { tripId: null }, '2026-03-01', 'A', 'B', 9_990, false, now);
  expect(milesBefore(t.expenses, '2026-12-08')).toBe(0);
});

test('a payer can pay less than HMRC, remembered by name, with the tax relief explained', () => {
  let s = emptyState();
  expect(rateFor(s, 'Imperial College')).toBe(55);
  s = setPayerRate(s, 'Imperial College', 45);
  expect(rateFor(s, ' imperial college ')).toBe(45);
  expect(rateFor(s, 'Acme')).toBe(55);
  expect(reliefText(45)).toMatch(/other 10p a mile/);
  expect(reliefText(55)).toBeNull();
  s = setPayerRate(s, 'Imperial College', 55);
  expect(rateFor(s, 'Imperial College')).toBe(55);
  const m = addMileage(emptyState(), { tripId: null }, '2026-12-08', 'A', 'B', 10, false, now, 45);
  expect(m.expenses[0].amountPence).toBe(450);
});
