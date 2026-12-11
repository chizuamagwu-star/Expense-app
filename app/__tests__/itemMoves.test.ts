import { applyItemRules, itemCategory, moveItem, receiptCategories } from '@/domain/itemMoves';
import { AppState } from '@/domain/types';
import { emptyState, expense, item } from '../test-support/helpers';

const at = '2026-12-05T12:00:00Z';
const shop = expense({ id: 'x', amountPence: 1000, occurredAt: at, merchant: "Sainsbury's", category: 'Groceries', items: [
  { ...item('Milk', 150), id: 'a' },
  { ...item('Meal deal', 400, 'Eating out'), id: 'b' },
  { ...item('Shampoo', 300), id: 'c' },
] });

test('a receipt split by category for the filter buttons', () => {
  expect(receiptCategories(shop)).toEqual([{ category: 'Groceries', pence: 600 }, { category: 'Eating out', pence: 400 }]);
  expect(itemCategory(shop, 'a')).toBe('Groceries');
  expect(itemCategory(shop, 'b')).toBe('Eating out');
});

test('moving one item moves only that item and is remembered for next time', () => {
  let s: AppState = { ...emptyState(), expenses: [shop] };
  s = moveItem(s, 'x', 'c', 'Personal care');
  expect(receiptCategories(s.expenses[0])).toEqual([
    { category: 'Eating out', pence: 400 }, { category: 'Groceries', pence: 300 }, { category: 'Personal care', pence: 300 }]);
  expect(s.expenses[0].category).toBe('Groceries');
  expect(s.itemRules).toEqual({ shampoo: 'Personal care' });
  const next = applyItemRules(expense({ amountPence: 280, occurredAt: at, items: [item('Shampoo', 280)] }), s.itemRules);
  expect(next.items[0].category).toBe('Personal care');
  expect(moveItem(s, 'x', 'nope', 'Health')).toBe(s);
});
