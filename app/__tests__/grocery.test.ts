import { addItem, addStaple, generateList, listFor, normaliseItemName, splitQuantity, toggleGrocery } from '@/domain/grocery';
import { emptyState, expense, item } from '../test-support/helpers';

const dec = { year: 2026, month: 12 }, nov = { year: 2026, month: 11 };
const now = new Date('2026-12-06T10:00:00Z');

test('normalises names so duplicates are spotted', () => {
  expect(normaliseItemName('Oat Milk 1L')).toBe('oat milk');
  expect(normaliseItemName('Eggs x12')).toBe('egg');
  expect(normaliseItemName('Tomatoes')).toBe('tomato');
  expect(normaliseItemName('Hummus')).toBe('hummus');
  expect(splitQuantity('2 oat milk')).toEqual({ quantity: 2, name: 'oat milk' });
});
test('never adds the same thing twice; re-adding a ticked item unticks it', () => {
  let s = addItem(emptyState(), 'oat milk', 'voice', dec, now);
  s = addItem(s, 'Oat Milk 1L', 'manual', dec, now);
  expect(listFor(s.groceries, dec)).toHaveLength(1);
  s = toggleGrocery(s, s.groceries[0].id);
  s = addItem(s, '2 oat milk', 'voice', dec, now);
  expect(listFor(s.groceries, dec)[0]).toMatchObject({ isTicked: false, quantity: 2, name: 'Oat milk' });
});
test('one tap builds the list from staples, leftovers and regular buys', () => {
  let s = addStaple(emptyState(), 'Bread');
  s = addItem(s, 'rice', 'manual', nov, now);
  s = addItem(s, 'bread', 'manual', nov, now);
  s = { ...s, expenses: [
    expense({ amountPence: 500, occurredAt: '2026-10-10T12:00:00Z', items: [item('Bananas', 100)] }),
    expense({ amountPence: 500, occurredAt: '2026-11-10T12:00:00Z', items: [item('Bananas', 100)] }),
    expense({ amountPence: 500, occurredAt: '2026-11-11T12:00:00Z', items: [item('Kiwi', 100)] }),
  ] };
  const r = generateList(s, dec, now);
  expect(r.result).toEqual({ staples: 1, carriedOver: 1, regulars: 1, total: 3 });
  expect(listFor(r.state.groceries, dec).map((g) => g.name)).toEqual(['Bread', 'Rice', 'Bananas']);
  expect(generateList(r.state, dec, now).result.total).toBe(0);
});
