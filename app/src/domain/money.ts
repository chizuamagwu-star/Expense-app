/** Money in minor units (pence). Never use floating point for money. */
export type Money = { pence: number; currency: string };

export const GBP = 'GBP';

export function money(pence: number, currency: string = GBP): Money {
  if (!Number.isInteger(pence)) throw new Error(`pence must be a whole number, got ${pence}`);
  return { pence, currency: currency.toUpperCase() };
}

export const pounds = (p: number, pence = 0, currency = GBP): Money =>
  money(p * 100 + (p < 0 ? -pence : pence), currency);

export const zero = (currency = GBP): Money => money(0, currency);

function sameCurrency(a: Money, b: Money) {
  if (a.currency !== b.currency) throw new Error(`Cannot combine ${a.currency} and ${b.currency}`);
}

export function add(a: Money, b: Money): Money {
  sameCurrency(a, b);
  return money(a.pence + b.pence, a.currency);
}

export function subtract(a: Money, b: Money): Money {
  sameCurrency(a, b);
  return money(a.pence - b.pence, a.currency);
}

export const negate = (m: Money): Money => money(-m.pence, m.currency);

export function sum(items: Money[], currency = GBP): Money {
  return items.reduce(add, zero(currency));
}

/** Splits into parts that add up exactly; leftover pence go to the first parts. */
export function split(m: Money, parts: number): Money[] {
  if (parts <= 0) throw new Error('parts must be positive');
  const base = Math.trunc(m.pence / parts);
  const remainder = m.pence - base * parts;
  const step = remainder >= 0 ? 1 : -1;
  return Array.from({ length: parts }, (_, i) => money(base + (i < Math.abs(remainder) ? step : 0), m.currency));
}

/** Rounds to the nearest multiple of `step` pence, halves away from zero. */
export function roundToNearest(m: Money, step: number): Money {
  const magnitude = Math.floor((Math.abs(m.pence) + Math.floor(step / 2)) / step) * step;
  return money(m.pence < 0 ? -magnitude : magnitude, m.currency);
}

const formatters = new Map<string, Intl.NumberFormat>();

/** "£1,234.50", "-£3.20" */
export function format(m: Money): string {
  let f = formatters.get(m.currency);
  if (!f) {
    f = new Intl.NumberFormat('en-GB', { style: 'currency', currency: m.currency });
    formatters.set(m.currency, f);
  }
  return f.format(m.pence / 100);
}

/** "1234.50" for an edit field: no symbol, no separators, no sign. */
export function plainText(m: Money): string {
  const abs = Math.abs(m.pence);
  return `${Math.trunc(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
}

/**
 * Reads one amount token: "12", "12.4", "£12.40", "45p", "£1,234.50".
 * Returns pence, or null if the token isn't an amount.
 */
export function parseAmountToken(token: string): number | null {
  let text = token.replace(/^[,.;:!?]+|[,.;:!?]+$/g, '');
  let hasPound = false;
  if (text.startsWith('£')) {
    text = text.slice(1);
    hasPound = true;
  }
  if (!hasPound && /^\d+p$/i.test(text)) return parseInt(text.slice(0, -1), 10);
  const match = /^(\d{1,9}|\d{1,3}(?:,\d{3})+)(?:\.(\d{1,2}))?$/.exec(text);
  if (!match) return null;
  const whole = parseInt(match[1].replace(/,/g, ''), 10);
  const fraction = match[2] ? parseInt(match[2].padEnd(2, '0'), 10) : 0;
  return whole * 100 + fraction;
}
