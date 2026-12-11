import { dayLabel, daysInMonth, dayTitle, momentOn, monthKey, monthOf, monthTitle, nextMonth, previousMonth, receiptDay, shiftDay } from '@/domain/month';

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

test('receipt dates: any real past day within a year, never the future', () => {
  const now = new Date('2026-12-06T13:00:00Z');
  expect(receiptDay('2026-11-28', now)).toBe('2026-11-28');
  expect(receiptDay('2026-12-06', now)).toBe('2026-12-06');
  expect(receiptDay('2026-12-07', now)).toBeNull();
  expect(receiptDay('2025-11-01', now)).toBeNull();
  expect(receiptDay('2026-13-40', now)).toBeNull();
  expect(receiptDay(null, now)).toBeNull();
});

test('stepping days and labels', () => {
  const now = new Date('2026-12-06T13:00:00Z');
  expect(shiftDay('2026-12-01', -1)).toBe('2026-11-30');
  expect(shiftDay('2027-03-27', 1)).toBe('2027-03-28');
  expect(dayLabel('2026-12-06', now)).toBe('Today');
  expect(dayLabel('2026-12-05', now)).toBe('Yesterday');
  expect(dayLabel('2026-12-02', now)).toBe('Wednesday 2 December');
  expect(momentOn('2026-12-06', now)).toBe(now);
  expect(momentOn('2026-12-02', now).toISOString()).toBe('2026-12-02T12:00:00.000Z');
});
