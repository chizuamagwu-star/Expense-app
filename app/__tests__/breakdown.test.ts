import { allocations, categoryGroups } from '@/domain/breakdown';
import { expense, item } from '../test-support/helpers';

const at = '2026-12-05T12:00:00Z';

test('groups by category, biggest first, with shops inside', () => {
  const g = categoryGroups([
    expense({ amountPence: 3000, occurredAt: at, category: 'Groceries', merchant: 'Tesco' }),
    expense({ amountPence: 2000, occurredAt: at, category: 'Groceries', merchant: 'Lidl' }),
    expense({ amountPence: 1000, occurredAt: at, category: 'Groceries', merchant: 'Tesco' }),
    expense({ amountPence: 1500, occurredAt: at, category: 'Transport', merchant: 'TfL' }),
    expense({ amountPence: 9999, occurredAt: at, category: 'Travel', isWork: true }),
  ]);
  expect(g.map((x) => [x.name, x.pence])).toEqual([['Groceries', 6000], ['Transport', 1500]]);
  expect(g[0].merchants).toEqual([{ name: 'Tesco', pence: 4000, count: 2 }, { name: 'Lidl', pence: 2000, count: 1 }]);
  expect(g[0].share).toBeCloseTo(0.8);
});
test('splits a supermarket receipt by item category', () => {
  const e = expense({ amountPence: 2000, occurredAt: at, category: 'Groceries', merchant: 'Tesco',
    items: [item('Bread', 150), item('Paracetamol', 50, 'Health'), item('Shampoo', 300, 'Personal care')] });
  expect(allocations(e).map((a) => [a.category, a.pence])).toEqual([['Groceries', 1650], ['Health', 50], ['Personal care', 300]]);
  const g = categoryGroups([e]);
  expect(g.reduce((t, x) => t + x.pence, 0)).toBe(2000);
  expect(g.find((x) => x.name === 'Health')?.allocations[0].itemName).toBe('Paracetamol');
});
test('uncategorised goes to Other', () => {
  expect(categoryGroups([expense({ amountPence: 100, occurredAt: at })])[0].name).toBe('Other');
});
