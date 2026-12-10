import { claimFileName, claimRows, formValue, guessSource } from '@/domain/claimExport';
import { claimsList, startTrip } from '@/domain/work';
import { emptyState, expense, item } from '../test-support/helpers';

const now = new Date('2026-12-09T18:00:00Z');
const base = {
  ...emptyState(),
  expenses: [
    { ...expense({ id: 'shop', amountPence: 3090, occurredAt: '2026-12-08T17:00:00Z', merchant: 'Tesco', category: 'Groceries' }), source: 'receipt' as const, vatPence: 300,
      items: [item('Sandwich', 340), item('Marlboro cigarettes 20', 1250), item('Notebook', 1500)] },
    expense({ id: 'train', amountPence: 4500, occurredAt: '2026-12-08T07:00:00Z', merchant: 'Avanti West Coast', category: 'Travel' }),
  ],
};

test('Excel rows and claim pack file names match one-to-one, personal items never named', () => {
  const s = startTrip(base, 'Leeds / visit', '2026-12-08', now, 'Company');
  const c = claimsList(s, now)[0];
  const rows = claimRows(c, { shop: 2 });
  expect(rows.map((r) => [r.date, r.shop, r.claimedPence, r.photos])).toEqual([
    ['2026-12-08', 'Avanti West Coast', 4500, []],
    ['2026-12-08', 'Tesco', 1840, ['2026-12-08 Tesco £18.40 (1 of 2)', '2026-12-08 Tesco £18.40 (2 of 2)']],
  ]);
  expect(rows[1].what).toBe('Sandwich, Notebook');
  expect(rows[1].vatPence).toBe(179);
  expect(claimFileName(c)).toBe('Expense claim - Leeds visit - 2026-12-09');
});

test('form boxes: values from the claim, and a first guess from the box name', () => {
  const s = startTrip(base, 'Leeds', '2026-12-08', now, 'Company');
  const c = claimsList(s, now)[0];
  expect(formValue('total', c, 'Chi', now)).toBe('£63.40');
  expect(formValue('from', c, 'Chi', now)).toBe('08/12/2026');
  expect(formValue('name', c, 'Chi Amagwu', now)).toBe('Chi Amagwu');
  expect(formValue('list', c, '', now).split('\n')).toHaveLength(2);
  expect(guessSource('Claimant Name')).toBe('name');
  expect(guessSource('Total amount claimed')).toBe('total');
  expect(guessSource('Budget holder name')).toBe('none');
  expect(guessSource('Purpose of expenditure')).toBe('claim');
  expect(guessSource('Date')).toBe('today');
});
