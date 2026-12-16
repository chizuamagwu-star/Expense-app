import { parseFlexibleAmount, parseQuickAdd, QuickAddError } from '@/domain/quickAdd';

test('reads a one-liner', () => {
  expect(parseQuickAdd('cash 12 haircut')).toEqual({ pence: 1200, description: 'haircut', isCash: true, isWork: false, daysAgo: 0 });
  expect(parseQuickAdd('£4.50 on coffee yesterday')).toMatchObject({ pence: 450, description: 'coffee', daysAgo: 1 });
  expect(parseQuickAdd('refund 10 amazon').pence).toBe(-1000);
  expect(parseQuickAdd('work 30 taxi').isWork).toBe(true);
});
test('rejects unclear input', () => {
  expect(() => parseQuickAdd('')).toThrow(QuickAddError);
  expect(() => parseQuickAdd('lunch')).toThrow('noAmount');
  expect(() => parseQuickAdd('12 lunch 4')).toThrow('moreThanOneAmount');
});
test('reads amounts as Shortcuts and tills show them', () => {
  expect(parseFlexibleAmount('£12.40')).toEqual({ pence: 1240, currency: 'GBP' });
  expect(parseFlexibleAmount('12,40')).toEqual({ pence: 1240, currency: 'GBP' });
  expect(parseFlexibleAmount('EUR 3.5')).toEqual({ pence: 350, currency: 'EUR' });
  expect(parseFlexibleAmount('(£5.00)')?.pence).toBe(-500);
  expect(parseFlexibleAmount('£1,234.56')?.pence).toBe(123456);
  expect(parseFlexibleAmount('abc')).toBeNull();
});
