// The four parts of a work claim, as on Imperial's E1 and most company forms: Travel, Mileage, Entertainment,
// and Hotels, meals and other. Everything is guessed, nothing is compulsory, and one tap changes it.
import { merchantName } from './breakdown';
import { dayKey } from './month';
import { HMRC_RATE_PENCE, LATER_RATE_PENCE, mileagePay, milesBefore } from './mileage';
import { AppState, ClaimMeta, ClaimSection, Expense, newId, TravelMode, WorkKind } from './types';

export const SECTIONS: { key: ClaimSection; label: string; icon: string }[] = [
  { key: 'travel', label: 'Travel', icon: '🚆' },
  { key: 'mileage', label: 'Mileage', icon: '🚗' },
  { key: 'entertainment', label: 'Entertainment', icon: '🍽️' },
  { key: 'other', label: 'Hotels, meals and other', icon: '🏨' },
];

export const TRAVEL_MODES: { key: TravelMode; label: string }[] = [
  { key: 'TAXI', label: 'Taxi or Uber' },
  { key: 'RAIL', label: 'Train' },
  { key: 'AIR TRAVEL', label: 'Flight' },
  { key: 'CAR HIRE', label: 'Car hire' },
  { key: 'CAR PARKING', label: 'Parking' },
  { key: 'OTHER', label: 'Other (bus, Tube, ferry…)' },
];

/** The E1's expense types for "Hotels, meals and other", common ones first. */
export const EXPENSE_TYPES = [
  'HOTEL / SUBSISTENCE', 'CONFERENCE FEES', 'BOOKS', 'EQUIPMENT PURCHASE', 'EXAMINATION FEES', 'INTERNET COST', 'LAB SUPPLIES',
  'MEMBERSHIP SUBS.', 'MOBILE CALLS/RENT', 'OFFICE SUNDRIES', 'PRIZES / AWARDS', 'RENTS PAYABLE', 'SAFETY EXPENSES',
  'SOFTWARE PURCHASES', 'TRAINING / COURSE FEES', 'AV EQUIPMENT', 'AV MATERIALS', 'CLEANING MATERIALS', 'CLOTHING & UNIFORMS',
  'COMPUTING EQUIP.', 'COURIERS / FREIGHT', 'COURSE MATERIAL', 'ELECTRICAL SUPPLIES', 'FURNITURE PURCHASE', 'GLASSWARE',
  'HAND / POWER TOOLS', 'HARDSHIP', 'HEALTH SCREENING', 'LAUNDRY', 'LIBRARY MUSIC', 'LIBRARY PERIODICALS', 'PATENTS/ROYALTIES',
  'PHOTOCOPYING', 'PHOTOGRAPHY', 'POSTAGES', 'PRINTING', 'PUBLICATION PRODUCTION', 'SAFETY TRAINING', 'SECURITY CONTRACTS ',
  'SECURITY EXPENSES', 'SOFTWARE LICENCES', 'STATIONERY', 'TELEPHONE CALLS/RENT', 'VEHICLE EXPENSES', 'WORKSHOP MATERIALS',
];
/** "HOTEL / SUBSISTENCE" → "Hotel / subsistence" for showing. */
export const typeLabel = (t: string) => { const s = t.trim().toLowerCase(); return s.charAt(0).toUpperCase() + s.slice(1); };

/** HMRC's approved rate for the first 10,000 business miles a tax year in your own car (55p from 6 April 2026;
 *  it was 45p before). A payer can pay less: see domain/mileage rateFor. */
export const MILEAGE_RATE_PENCE = HMRC_RATE_PENCE;

const shop = (e: Expense) => `${merchantName(e)} ${e.merchantRaw}`.toLowerCase();
const TAXI = /\b(uber|bolt|taxi|cab|cabs|addison lee|free ?now|gett|ola|lyft|minicab|kabbee)\b/;
const AIR = /\b(airways|airlines?|easyjet|ryanair|wizz|jet2|klm|lufthansa|air france|emirates|qatar|flybe|loganair|vueling|iberia|tui)\b/;
const RAIL = /\b(rail|railway|trainline|avanti|lner|gwr|great western|southern|thameslink|southeastern|northern|crosscountry|scotrail|eurostar|c2c|chiltern|transpennine|elizabeth line|heathrow express|gatwick express|stansted express)\b/;
const PARK = /\b(parking|ncp|ringgo|justpark|paybyphone|car park|apcoa|q-park)\b/;
const HIRE = /\b(hertz|enterprise|europcar|sixt|avis|budget rent|zipcar|car hire|rental)\b/;
const HOTEL = /\b(hotel|inn|travelodge|premier inn|hilton|marriott|holiday inn|ibis|novotel|airbnb|booking\.com|hostel|radisson|accor)\b/;

export function guessMode(e: Expense): TravelMode {
  const s = shop(e);
  if (TAXI.test(s)) return 'TAXI';
  if (AIR.test(s)) return 'AIR TRAVEL';
  if (RAIL.test(s)) return 'RAIL';
  if (PARK.test(s)) return 'CAR PARKING';
  if (HIRE.test(s)) return 'CAR HIRE';
  return 'OTHER';
}

const TRAVEL_CATS = new Set(['Transport', 'Travel']);
/** Which part of the claim a purchase goes in: what you picked, else a guess from what it is. */
export function sectionOf(e: Expense): ClaimSection {
  if (e.source === 'mileage' || e.mileage) return 'mileage';
  if (e.claimSection) return e.claimSection;
  if (e.guests && e.guests.count > 1) return 'entertainment';
  if (HOTEL.test(shop(e))) return 'other';
  if (e.travel?.from || e.travel?.to) return 'travel';
  if (TRAVEL_CATS.has(e.category ?? '') || TAXI.test(shop(e)) || AIR.test(shop(e)) || RAIL.test(shop(e)) || PARK.test(shop(e)) || HIRE.test(shop(e))) return 'travel';
  return 'other';
}

const FOOD = new Set(['Eating out', 'Groceries']);
export function expenseTypeOf(e: Expense): string {
  if (e.expenseType) return e.expenseType;
  if (HOTEL.test(shop(e)) || FOOD.has(e.category ?? '') || TRAVEL_CATS.has(e.category ?? '')) return 'HOTEL / SUBSISTENCE';
  if (/\b(book|waterstones|blackwell)/.test(shop(e))) return 'BOOKS';
  if (/\b(conference|congress|summit|symposium|eventbrite)\b/.test(shop(e))) return 'CONFERENCE FEES';
  if (/\b(ryman|paperchase|stationery|staples)\b/.test(shop(e))) return 'STATIONERY';
  if (/\b(post office|royal mail)\b/.test(shop(e))) return 'POSTAGES';
  return 'OFFICE SUNDRIES';
}

/** A work meal: eating out on a claim. The app asks "Was anyone with you?" only on these. */
export const isWorkMeal = (e: Expense) => e.isWork && e.category === 'Eating out';

const edit = (state: AppState, id: string, change: (e: Expense) => Expense): AppState =>
  ({ ...state, expenses: state.expenses.map((e) => (e.id === id ? change(e) : e)) });

export const setSection = (s: AppState, id: string, section: ClaimSection) => edit(s, id, (e) => ({ ...e, claimSection: section }));
export const setTravel = (s: AppState, id: string, travel: Expense['travel']) => edit(s, id, (e) => ({ ...e, travel: { ...e.travel, ...travel } }));
export const setExpenseType = (s: AppState, id: string, t: string) => edit(s, id, (e) => ({ ...e, expenseType: t }));
/** Guests on a work meal. With one or more guests it moves to Entertainment; clearing them moves it back. */
export const setGuests = (s: AppState, id: string, guests: Expense['guests'] | null) =>
  edit(s, id, (e) => {
    const { guests: _old, ...rest } = e;
    if (!guests) return { ...rest, claimSection: e.claimSection === 'entertainment' ? undefined : e.claimSection };
    return { ...rest, guests, claimSection: 'entertainment' };
  });

/** "I drove": a mileage line on a claim. No receipt; paid by the mile (both ways if it was a return trip), at 25p
 *  for any miles past 10,000 in the tax year. */
export function addMileage(state: AppState, claim: { tripId: string | null }, day: string, from: string, to: string, miles: number, returnTrip: boolean, now: Date, ratePence = MILEAGE_RATE_PENCE): AppState {
  const total = Math.round(miles * (returnTrip ? 2 : 1) * 10) / 10;
  const pay = mileagePay(milesBefore(state.expenses, day), total, ratePence);
  const e: Expense = {
    id: newId(), amountPence: pay.pence, currency: 'GBP', occurredAt: `${day}T12:00:00.000Z`,
    merchant: `Mileage: ${from} to ${to}`, merchantRaw: 'Mileage', category: 'Travel', isWork: true, status: 'confirmed', confidence: 1,
    note: null, source: 'mileage', items: [], createdAt: now.toISOString(), tripId: claim.tripId,
    travel: { from, to, returnTrip }, mileage: { miles: total, ratePence, ...(pay.laterMiles ? { laterMiles: pay.laterMiles, laterRatePence: Math.min(ratePence, LATER_RATE_PENCE) } : {}) }, claimSection: 'mileage',
  };
  return { ...state, expenses: [...state.expenses, e] };
}

/** Paid in another currency: keeps what the receipt said and the pounds it came to. rate = pounds per 1 unit. */
export function setForeign(state: AppState, id: string, currency: string, amountMinor: number, rate: number): AppState {
  return edit(state, id, (e) => {
    const pence = Math.round(amountMinor * rate);
    const scale = e.amountPence ? pence / e.amountPence : 1;
    return {
      ...e, foreign: { currency: currency.toUpperCase(), amountMinor }, amountPence: pence,
      // Receipt lines were read in the other currency: scale them to pounds so the claim adds up.
      items: e.items.map((l) => ({ ...l, pricePence: Math.round(l.pricePence * scale), offPence: l.offPence ? Math.round(l.offPence * scale) : l.offPence, shelfPence: l.shelfPence ? Math.round(l.shelfPence * scale) : l.shelfPence })),
      vatPence: e.vatPence ? Math.round(e.vatPence * scale) : e.vatPence,
      adjustments: e.adjustments?.map((a) => ({ ...a, pence: Math.round(a.pence * scale) })),
    };
  });
}
export const foreignLabel = (f: NonNullable<Expense['foreign']>) =>
  `${(f.amountMinor / 100).toLocaleString('en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${f.currency}`;

export const COMMON_CURRENCIES = ['EUR', 'USD', 'CHF', 'SEK', 'NOK', 'DKK', 'PLN', 'CZK', 'CAD', 'AUD', 'JPY', 'CNY', 'INR', 'NGN', 'AED'];

/** Claim details (advance, budget codes, abroad, purpose). Budget codes are remembered for next time. */
export function setClaimMeta(state: AppState, key: string, meta: Partial<ClaimMeta>): AppState {
  const next = { ...state.claims?.[key], ...meta };
  const codes = meta.costCentre !== undefined || meta.project !== undefined
    ? { ...state.lastCodes, ...(meta.costCentre !== undefined ? { costCentre: meta.costCentre } : {}), ...(meta.project !== undefined ? { project: meta.project } : {}) }
    : state.lastCodes;
  return { ...state, claims: { ...state.claims, [key]: next }, lastCodes: codes };
}

/** Money on a claim after any advance: owed to you, or to hand back. */
export function settle(totalPence: number, advancePence: number | undefined): { advance: number; owed: number; handBack: number } {
  const advance = Math.max(0, advancePence ?? 0);
  const net = totalPence - advance;
  return { advance, owed: Math.max(0, net), handBack: Math.max(0, -net) };
}

/** Days for the travel and mileage lines: "08/12/26" (the E1 shows dates this way). */
export const formDay = (iso: string) => { const d = dayKey(new Date(iso)); return `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(2, 4)}`; };

/**
 * "What was it?": one question instead of section + travel mode. Each answer says where it goes on the form.
 * Hotel and Meal are both "Hotel / subsistence" on the E1; Something else lets you pick the form's type.
 */
export const WORK_KINDS: { key: WorkKind; label: string; section: ClaimSection; mode?: TravelMode; journey?: boolean }[] = [
  { key: 'taxi', label: '🚕 Taxi or Uber', section: 'travel', mode: 'TAXI', journey: true },
  { key: 'train', label: '🚆 Train', section: 'travel', mode: 'RAIL', journey: true },
  { key: 'flight', label: '✈️ Flight', section: 'travel', mode: 'AIR TRAVEL', journey: true },
  { key: 'bus', label: '🚌 Bus or Tube', section: 'travel', mode: 'OTHER', journey: true },
  { key: 'parking', label: '🅿️ Parking', section: 'travel', mode: 'CAR PARKING' },
  { key: 'hire', label: '🚗 Car hire', section: 'travel', mode: 'CAR HIRE', journey: true },
  { key: 'hotel', label: '🏨 Hotel', section: 'other' },
  { key: 'meal', label: '🍽️ Meal', section: 'other' },
  { key: 'guests', label: '🥂 Meal with guests', section: 'entertainment' },
  { key: 'other', label: '📦 Something else', section: 'other' },
];
export const workKind = (k: WorkKind) => WORK_KINDS.find((x) => x.key === k)!;

const MODE_KIND: Record<TravelMode, WorkKind> = { TAXI: 'taxi', RAIL: 'train', 'AIR TRAVEL': 'flight', OTHER: 'bus', 'CAR PARKING': 'parking', 'CAR HIRE': 'hire' };

/** What it was: your pick, else worked out from where it sits on the form and what the shop is. */
export function kindOf(e: Expense): WorkKind {
  if (e.workKind) return e.workKind;
  const section = sectionOf(e);
  if (section === 'entertainment') return 'guests';
  if (section === 'travel') return MODE_KIND[e.travel?.mode ?? guessMode(e)] ?? 'bus';
  if (HOTEL.test(shop(e))) return 'hotel';
  if (FOOD.has(e.category ?? '')) return 'meal';
  return 'other';
}

/** Picking "What was it?" sets the form section, the travel mode and the expense type to match. */
export function setKind(state: AppState, id: string, kind: WorkKind): AppState {
  const k = workKind(kind);
  return edit(state, id, (e) => {
    const { guests: _g, expenseType: _t, ...rest } = e;
    const next: Expense = { ...rest, workKind: kind, claimSection: k.section };
    if (k.mode) next.travel = { ...e.travel, mode: k.mode };
    if (kind === 'hotel' || kind === 'meal') next.expenseType = 'HOTEL / SUBSISTENCE';
    if (kind === 'other' && e.expenseType && e.expenseType !== 'HOTEL / SUBSISTENCE') next.expenseType = e.expenseType;
    if (kind === 'guests' && e.guests) next.guests = e.guests;
    return next;
  });
}
