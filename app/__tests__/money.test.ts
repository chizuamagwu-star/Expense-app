import { format, money, parseAmountToken, roundToNearest, split, sum } from '@/domain/money';

test('formats in pounds, UK style', () => {
  expect(format(money(123450))).toBe('£1,234.50');
  expect(format(money(-500))).toBe('-£5.00');
});
test('parses typed amounts', () => {
  expect(parseAmountToken('12')).toBe(1200);
  expect(parseAmountToken('12.4')).toBe(1240);
  expect(parseAmountToken('£12.40')).toBe(1240);
  expect(parseAmountToken('45p')).toBe(45);
  expect(parseAmountToken('£1,234.50')).toBe(123450);
  expect(parseAmountToken('haircut')).toBeNull();
});
test('split keeps every penny', () => {
  const parts = split(money(1000), 3);
  expect(parts.map((p) => p.pence)).toEqual([334, 333, 333]);
  expect(sum(parts).pence).toBe(1000);
});
test('rounds to £5 for city averages', () => {
  expect(roundToNearest(money(31249), 500).pence).toBe(31000);
  expect(roundToNearest(money(31250), 500).pence).toBe(31500);
});
