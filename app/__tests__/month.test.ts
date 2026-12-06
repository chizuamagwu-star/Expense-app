import { daysInMonth, dayTitle, monthKey, monthOf, monthTitle, nextMonth, previousMonth } from '@/domain/month';

test('uses UK time: 23:30 UTC on 30 June is 1 July in London', () => {
  expect(monthKey(monthOf(new Date('2026-06-30T23:30:00Z')))).toBe('2026-07');
  expect(monthKey(monthOf(new Date('2026-12-31T23:30:00Z')))).toBe('2026-12');
});
test('month arithmetic wraps years', () => {
  expect(nextMonth({ year: 2026, month: 12 })).toEqual({ year: 2027, month: 1 });
  expect(previousMonth({ year: 2026, month: 1 })).toEqual({ year: 2025, month: 12 });
  expect(daysInMonth({ year: 2028, month: 2 })).toBe(29);
});
test('titles read the UK way', () => {
  expect(monthTitle({ year: 2026, month: 12 })).toBe('December 2026');
  expect(dayTitle(new Date('2026-12-06T12:00:00Z'))).toBe('Sunday 6 December');
});
