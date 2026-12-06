/** A calendar month in UK time, the key for limits and grocery lists. */
export type Month = { year: number; month: number };

export const UK_TIME_ZONE = 'Europe/London';

const partsFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: UK_TIME_ZONE,
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
});

/** Year, month and day of a moment, in London time. */
export function ukDateParts(date: Date): { year: number; month: number; day: number } {
  const parts = Object.fromEntries(partsFormatter.formatToParts(date).map((p) => [p.type, p.value]));
  return { year: Number(parts.year), month: Number(parts.month), day: Number(parts.day) };
}

export function monthOf(date: Date): Month {
  const { year, month } = ukDateParts(date);
  return { year, month };
}

export const monthKey = (m: Month) => `${m.year}-${String(m.month).padStart(2, '0')}`;

export function parseMonthKey(key: string): Month | null {
  const match = /^(\d{4})-(\d{2})$/.exec(key);
  if (!match) return null;
  const month = Number(match[2]);
  return month >= 1 && month <= 12 ? { year: Number(match[1]), month } : null;
}

export const nextMonth = (m: Month): Month => (m.month === 12 ? { year: m.year + 1, month: 1 } : { year: m.year, month: m.month + 1 });
export const previousMonth = (m: Month): Month => (m.month === 1 ? { year: m.year - 1, month: 12 } : { year: m.year, month: m.month - 1 });
export const compareMonths = (a: Month, b: Month) => (a.year - b.year) * 12 + (a.month - b.month);
export const sameMonth = (a: Month, b: Month) => compareMonths(a, b) === 0;

export function daysInMonth(m: Month): number {
  return new Date(Date.UTC(m.year, m.month, 0)).getUTCDate();
}

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** "December 2026" */
export const monthTitle = (m: Month) => `${MONTH_NAMES[m.month - 1]} ${m.year}`;

/** "Sunday 6 December", in London time. */
export function dayTitle(date: Date): string {
  const { year, month, day } = ukDateParts(date);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return `${WEEKDAYS[weekday]} ${day} ${MONTH_NAMES[month - 1]}`;
}

/** "2026-12-06", the London calendar day of a moment. */
export function dayKey(date: Date): string {
  const { year, month, day } = ukDateParts(date);
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

const hourFormatter = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: '2-digit', hourCycle: 'h23' });

/** Hour of the day (0-23) in London. */
export function ukHour(date: Date): number {
  return Number(hourFormatter.formatToParts(date).find((p) => p.type === 'hour')?.value ?? 0);
}

/** The London day before a "2026-12-06" day key. */
export function previousDayKey(day: string): string {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
}
