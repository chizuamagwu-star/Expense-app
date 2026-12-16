// Mileage in your own car. HMRC's approved rates: a higher rate for the first 10,000 business miles in a tax year
// (6 April to 5 April), then 25p a mile. The app counts the miles you've logged since 6 April to know which applies.
import { dayKey } from './month';
import { AppState, Expense } from './types';

export const LATER_RATE_PENCE = 25;
export const MILES_AT_FIRST_RATE = 10_000;

/** The 6 April that starts the tax year a day (YYYY-MM-DD) falls in. */
export function taxYearStart(day: string): string {
  const y = Number(day.slice(0, 4));
  return day.slice(5) >= '04-06' ? `${y}-04-06` : `${y - 1}-04-06`;
}

/** Miles already logged in the same tax year, on or before that day. */
export function milesBefore(expenses: Expense[], day: string, exceptId?: string): number {
  const start = taxYearStart(day);
  return expenses.reduce((t, e) => {
    if (!e.mileage || e.id === exceptId) return t;
    const d = dayKey(new Date(e.occurredAt));
    return d >= start && d <= day ? t + e.mileage.miles : t;
  }, 0);
}

/** What a journey pays, given the miles already logged this tax year. */
export function mileagePay(before: number, miles: number, firstRatePence: number) {
  const firstMiles = Math.max(0, Math.min(miles, MILES_AT_FIRST_RATE - before));
  const laterMiles = Math.round((miles - firstMiles) * 10) / 10;
  return { pence: Math.round(firstMiles * firstRatePence + laterMiles * Math.min(firstRatePence, LATER_RATE_PENCE)), firstMiles, laterMiles };
}

/** "30 miles at 45p", or "20 miles at 45p and 10 at 25p" once past 10,000 this tax year. */
export function mileageRateText(m: NonNullable<Expense['mileage']>): string {
  const later = m.laterMiles ?? 0;
  if (!later) return `${m.miles} miles at ${m.ratePence}p`;
  const first = Math.round((m.miles - later) * 10) / 10;
  return first > 0 ? `${first} miles at ${m.ratePence}p and ${later} at ${m.laterRatePence ?? LATER_RATE_PENCE}p` : `${m.miles} miles at ${m.laterRatePence ?? LATER_RATE_PENCE}p`;
}

/** The average rate in pounds a mile, for a form's "cost per mile" box. */
export const poundsPerMile = (m: NonNullable<Expense['mileage']>, pence: number): number =>
  m.laterMiles ? Math.round((pence / m.miles) * 100) / 10000 : m.ratePence / 100;

/** HMRC's rate for the first 10,000 miles a tax year (55p from 6 April 2026; 45p before). */
export const HMRC_RATE_PENCE = 55;
const payerKey = (payer: string | null | undefined) => (payer ?? '').trim().toLowerCase();

/** The rate a payer pays a mile: what you set for them, else HMRC's. */
export const rateFor = (state: AppState, payer: string | null | undefined): number =>
  state.mileageRates?.[payerKey(payer)] ?? HMRC_RATE_PENCE;

/** Remembers what a payer pays a mile. HMRC's rate (or more) clears it, so it follows HMRC again. */
export function setPayerRate(state: AppState, payer: string | null | undefined, pence: number): AppState {
  const rates = { ...(state.mileageRates ?? {}) };
  if (!(pence > 0) || pence >= HMRC_RATE_PENCE) delete rates[payerKey(payer)];
  else rates[payerKey(payer)] = Math.round(pence);
  return { ...state, mileageRates: rates };
}

/** Paid less than HMRC's rate: the difference can be claimed back from HMRC as tax relief. Facts only. */
export const reliefText = (pence: number): string | null =>
  pence < HMRC_RATE_PENCE ? `HMRC’s rate is ${HMRC_RATE_PENCE}p. You can claim tax relief on the other ${HMRC_RATE_PENCE - pence}p a mile from HMRC (Mileage Allowance Relief).` : null;
