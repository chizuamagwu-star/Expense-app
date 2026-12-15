/** Date of birth kept as "DD/MM/YYYY", picked as day, month and year. */
export type DobParts = { day?: number; month?: number; year?: number };

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export function readDob(text?: string): DobParts {
  const m = /^\s*(\d{1,2})\D+(\d{1,2})\D+(\d{4})\s*$/.exec(text ?? '');
  if (!m) return {};
  const [day, month, year] = [Number(m[1]), Number(m[2]), Number(m[3])];
  return { day: day >= 1 && day <= 31 ? day : undefined, month: month >= 1 && month <= 12 ? month : undefined, year };
}

export function daysIn(month?: number, year?: number): number {
  if (!month) return 31;
  return new Date(Date.UTC(year ?? 2000, month, 0)).getUTCDate();
}

/** Text only once all three are chosen; the day is pulled back if the month is shorter. */
export function writeDob(p: DobParts): string {
  if (!p.day || !p.month || !p.year) return '';
  const day = Math.min(p.day, daysIn(p.month, p.year));
  return `${String(day).padStart(2, '0')}/${String(p.month).padStart(2, '0')}/${p.year}`;
}

/** Newest first, from 15 years ago back to 1930. */
export function birthYears(now: Date): number[] {
  const out: number[] = [];
  for (let y = now.getFullYear() - 15; y >= 1930; y--) out.push(y);
  return out;
}
