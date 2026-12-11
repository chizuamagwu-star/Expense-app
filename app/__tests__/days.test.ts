import { calendarWeeks, categoriesIn, cellAmount, dailyTotals, deleteExpense, editExpense, expensesOn, groupByDay, mergeReceiptParts, searchExpenses } from '@/domain/days';
import { emptyState, expense } from '../test-support/helpers';

const dec = { year: 2026, month: 12 };
const list = [
  expense({ id: 'a', amountPence: 3000, occurredAt: '2026-12-05T10:00:00Z', merchant: 'Tesco', category: 'Groceries' }),
  expense({ id: 'b', amountPence: 534, occurredAt: '2026-12-05T18:00:00Z', merchant: 'Pret', category: 'Eating out' }),
  expense({ id: 'c', amountPence: 9000, occurredAt: '2026-12-05T12:00:00Z', merchant: 'Trainline', category: 'Travel', isWork: true }),
  expense({ id: 'd', amountPence: 1200, occurredAt: '2026-12-01T00:30:00Z', merchant: 'Lidl', category: 'Groceries' }),
  expense({ id: 'e', amountPence: 800, occurredAt: '2026-11-30T23:30:00Z', merchant: 'Boots', category: 'Health' }),
];

test('daily totals per London day, work left out', () => {
  const t = dailyTotals(list, dec);
  expect(t.get(5)).toBe(3534);
  expect(t.get(1)).toBe(1200);
  expect(t.has(30)).toBe(false);
});
test('calendar starts on Monday', () => {
  const w = calendarWeeks(dec); // 1 December 2026 is a Tuesday
  expect(w[0]).toEqual([null, 1, 2, 3, 4, 5, 6]);
  expect(w.flat().filter(Boolean)).toHaveLength(31);
  expect(w.every((r) => r.length === 7)).toBe(true);
});
test('a day’s purchases, newest first', () => {
  expect(expensesOn(list, '2026-12-05').map((e) => e.id)).toEqual(['b', 'c', 'a']);
});
test('short amounts for calendar cells', () => {
  expect(cellAmount(3534)).toBe('£35.34');
  expect(cellAmount(13550)).toBe('£136');
});
test('search by shop or item, filter by category', () => {
  expect(searchExpenses(list, { text: 'tesco' }).map((e) => e.id)).toEqual(['a']);
  expect(searchExpenses(list, { category: 'Groceries' }).map((e) => e.id)).toEqual(['a', 'd']);
  expect(searchExpenses(list, {}).map((e) => e.id)).toEqual(['b', 'c', 'a', 'd', 'e']);
});
test('grouped by day with a total', () => {
  const g = groupByDay(searchExpenses(list, {}));
  expect(g.map((d) => [d.day, d.totalPence])).toEqual([['2026-12-05', 3534], ['2026-12-01', 1200], ['2026-11-30', 800]]);
});
test('edit and delete', () => {
  const s = { ...emptyState(), expenses: list };
  const edited = editExpense(s, 'a', { amountPence: 3100, category: 'Shopping' }).expenses.find((e) => e.id === 'a')!;
  expect(edited).toMatchObject({ amountPence: 3100, category: 'Shopping', status: 'confirmed' });
  expect(deleteExpense(s, 'b').expenses.map((e) => e.id)).toEqual(['a', 'c', 'd', 'e']);
});
test('two photos of one receipt count once', () => {
  const l = (name: string, pricePence: number) => ({ name, pricePence, quantity: 1 });
  const top = { merchant: 'Sainsbury’s', merchantRaw: 'SAINSBURYS', totalPence: null, date: '2026-12-06', items: [l('Milk', 145), l('Bread', 110), l('Eggs', 230)] };
  const bottom = { merchant: null, merchantRaw: null, totalPence: 1185, date: null, items: [l('Eggs', 230), l('Rice', 300), l('Pasta', 400)] };
  const m = mergeReceiptParts(top, bottom);
  expect(m.items.map((i) => i.name)).toEqual(['Milk', 'Bread', 'Eggs', 'Rice', 'Pasta']);
  expect(m).toMatchObject({ merchant: 'Sainsbury’s', totalPence: 1185, date: '2026-12-06' });
  expect(mergeReceiptParts(top, { ...bottom, items: [l('Rice', 300)] }).items).toHaveLength(4);
});

test('a day’s categories for the filter buttons, biggest first', () => {
  expect(categoriesIn(expensesOn(list, '2026-12-05'))).toEqual([
    { category: 'Groceries', pence: 3000, count: 1 },
    { category: 'Eating out', pence: 534, count: 1 },
    { category: 'Travel', pence: 0, count: 1 },
  ]);
});
