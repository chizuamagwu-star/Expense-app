import { addBoughtItem, leftToList, moveItem, removeBoughtItem } from '@/domain/itemMoves';
import { insights, periodFor } from '@/domain/insights';
import { emptyState, expense } from '../test-support/helpers';

const tap = expense({ id: 'tap', amountPence: 1200, occurredAt: '2026-12-05T18:00:00Z', merchant: 'Tesco', category: 'Groceries' });
const start = { ...emptyState(), expenses: [tap] };

test('adds what you bought to a card tap without changing the total', () => {
  let s = addBoughtItem(start, 'tap', { name: '  oat  milk ', quantity: 2, pricePence: 290 });
  s = addBoughtItem(s, 'tap', { name: 'Bread', quantity: 1, pricePence: null });
  const e = s.expenses[0];
  expect(e.amountPence).toBe(1200);
  expect(e.items.map((i) => [i.name, i.quantity, i.pricePence, i.category])).toEqual([['Oat milk', 2, 290, null], ['Bread', 1, 0, null]]);
  expect(leftToList(e)).toBe(910);
  // They show up in Insights as items.
  const r = insights(s.expenses, periodFor('week', '2026-12-06'));
  expect(r.items.map((i) => i.name)).toEqual(['Oat milk', 'Bread']);
  expect(r.totalPence).toBe(1200);
});

test('refuses blank names and prices past the total', () => {
  expect(addBoughtItem(start, 'tap', { name: '  ', quantity: 1, pricePence: 100 })).toBe(start);
  expect(addBoughtItem(start, 'tap', { name: 'TV', quantity: 1, pricePence: 1300 })).toBe(start);
  expect(addBoughtItem(start, 'nope', { name: 'Milk', quantity: 1, pricePence: 100 })).toBe(start);
});

test('uses the category you gave that item before, and can be removed', () => {
  let s = addBoughtItem(start, 'tap', { name: 'Meal deal', quantity: 1, pricePence: 400 });
  s = moveItem(s, 'tap', s.expenses[0].items[0].id, 'Eating out');
  s = addBoughtItem({ ...s, expenses: [{ ...tap, id: 'tap2' }] }, 'tap2', { name: 'meal deal', quantity: 1, pricePence: 400 });
  expect(s.expenses[0].items[0].category).toBe('Eating out');
  s = removeBoughtItem(s, 'tap2', s.expenses[0].items[0].id);
  expect(s.expenses[0].items).toEqual([]);
});
