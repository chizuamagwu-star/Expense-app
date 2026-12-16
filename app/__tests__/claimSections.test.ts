import { addMileage, guessMode, sectionOf, setClaimMeta, setForeign, setGuests, settle, expenseTypeOf } from '@/domain/claimSections';
import { e1Pages } from '@/domain/e1';
import { claimsList, startTrip } from '@/domain/work';
import { emptyState, expense, item } from '../test-support/helpers';

const now = new Date('2026-12-09T18:00:00Z');
const at = '2026-12-08T10:00:00Z';
const w = (p: Parameters<typeof expense>[0]) => expense({ isWork: true, ...p });

test('each purchase goes in the right part of the claim, guessed from what it is', () => {
  expect(sectionOf(w({ amountPence: 2350, occurredAt: at, merchant: 'Uber', category: 'Transport' }))).toBe('travel');
  expect(guessMode(w({ amountPence: 2350, occurredAt: at, merchant: 'Uber' }))).toBe('TAXI');
  expect(guessMode(w({ amountPence: 4500, occurredAt: at, merchant: 'Avanti West Coast' }))).toBe('RAIL');
  expect(guessMode(w({ amountPence: 9900, occurredAt: at, merchant: 'easyJet' }))).toBe('AIR TRAVEL');
  expect(guessMode(w({ amountPence: 600, occurredAt: at, merchant: 'NCP' }))).toBe('CAR PARKING');
  const hotel = w({ amountPence: 12000, occurredAt: at, merchant: 'Premier Inn', category: 'Travel' });
  expect(sectionOf(hotel)).toBe('other');
  expect(expenseTypeOf(hotel)).toBe('HOTEL / SUBSISTENCE');
  expect(sectionOf({ ...hotel, claimSection: 'travel' })).toBe('travel');
  expect(sectionOf(w({ amountPence: 900, occurredAt: at, merchant: 'Pret', category: 'Eating out' }))).toBe('other');
});

test('guests make a work meal Entertainment, and removing them puts it back', () => {
  const s0 = { ...emptyState(), expenses: [w({ id: 'd', amountPence: 8600, occurredAt: at, merchant: 'Dishoom', category: 'Eating out' })] };
  const s1 = setGuests(s0, 'd', { name: 'Dr Ada Obi', organisation: 'UCL', count: 3, nonStaff: true });
  expect(sectionOf(s1.expenses[0])).toBe('entertainment');
  expect(sectionOf(setGuests(s1, 'd', null).expenses[0])).toBe('other');
});

test('mileage at HMRC’s 55p a mile, return trips count both ways', () => {
  const s = addMileage(emptyState(), { tripId: null }, '2026-12-08', 'South Kensington', 'Silwood Park', 25, true, now);
  const e = s.expenses[0];
  expect(e.amountPence).toBe(2750);
  expect(e.mileage).toEqual({ miles: 50, ratePence: 55 });
  expect(sectionOf(e)).toBe('mileage');
});

test('foreign receipts are kept in their currency and claimed in pounds, lines scaled to match', () => {
  const s0 = { ...emptyState(), expenses: [w({ id: 'f', amountPence: 4000, occurredAt: at, merchant: 'Café de Flore', items: [item('Lunch', 3000), item('Water', 1000)], vatPence: 400 })] };
  const e = setForeign(s0, 'f', 'eur', 4000, 0.85).expenses[0];
  expect(e.amountPence).toBe(3400);
  expect(e.foreign).toEqual({ currency: 'EUR', amountMinor: 4000 });
  expect(e.items.map((i) => i.pricePence)).toEqual([2550, 850]);
  expect(e.vatPence).toBe(340);
});

test('an advance turns the total into money owed to you or money to hand back', () => {
  expect(settle(25000, 30000)).toEqual({ advance: 30000, owed: 0, handBack: 5000 });
  expect(settle(25000, 10000)).toEqual({ advance: 10000, owed: 15000, handBack: 0 });
  expect(settle(25000, undefined)).toEqual({ advance: 0, owed: 25000, handBack: 0 });
  let s = startTrip(emptyState(), 'Leeds', '2026-12-08', now, 'Imperial');
  const key = `trip:${s.trips[0].id}`;
  s = { ...s, expenses: [w({ amountPence: 4500, occurredAt: at, merchant: 'Avanti', tripId: s.trips[0].id })] };
  s = setClaimMeta(s, key, { advancePence: 10000, costCentre: 'CC123' });
  const c = claimsList(s, now)[0];
  expect([c.owedPence, c.handBackPence]).toEqual([0, 5500]);
  expect(s.lastCodes).toEqual({ costCentre: 'CC123' });
});

test('the E1 gets every line in its own section, codes, advance and the student box', () => {
  let s = startTrip(emptyState(), 'Leeds open day', '2026-12-08', now, 'Imperial');
  const tripId = s.trips[0].id, key = `trip:${tripId}`;
  s = { ...s, profile: { ...s.profile, claimant: { fullName: 'Ms Chizu Amagwu', staffId: '01234567', studentOrVisitor: true, dateOfBirth: '01/02/2000', address: '1 Exhibition Rd, London', postcode: 'SW7 2AZ', sortCode: '12-34-56', accountNumber: '12345678', bankName: 'Monzo' } } };
  s = { ...s, expenses: [
    w({ id: 'u', amountPence: 2350, occurredAt: at, merchant: 'Uber', category: 'Transport', tripId, travel: { from: 'Heathrow', to: 'Hotel' } }),
    w({ id: 'h', amountPence: 12000, occurredAt: at, merchant: 'Premier Inn', category: 'Travel', tripId }),
    w({ id: 'd', amountPence: 8600, occurredAt: '2026-12-09T19:00:00Z', merchant: 'Dishoom', category: 'Eating out', tripId, guests: { name: 'Dr Ada Obi', organisation: 'UCL', count: 3, nonStaff: true } }),
  ] };
  s = addMileage(s, { tripId }, '2026-12-09', 'Leeds', 'York', 25, false, now);
  s = setClaimMeta(s, key, { advancePence: 5000, costCentre: 'CC123', project: 'P-9' });
  const pages = e1Pages(claimsList(s, now)[0], s.profile);
  expect(pages).toHaveLength(1);
  const p = pages[0];
  expect([p.C13, p.D13, p.F13, p.G13, p.J13, p.K13]).toEqual(['08/12/26', 'Taxi', 'Heathrow', 'Hotel', 23.5, false]);
  expect([p.D24, p.F24, p.G24]).toEqual([25, 'Leeds', 'York']);
  expect(p.J24).toBeUndefined(); // the form works it out at 45p
  expect([p.D32, p.E32, p.G32, p.J32, p.K32]).toEqual(['Dr Ada Obi', 'UCL, at Dishoom', 3, 86, true]);
  expect([p.D41, p.J41]).toEqual(['Hotel / Subsistence', 120]);
  expect([p.D3, p.D4, p.I5, p.G7, p.G8, p.J10, p.M7, p.M9]).toEqual(['Ms Chizu Amagwu', '01234567', '01/02/2000', '1 Exhibition Rd', 'London', 'SW7 2AZ', '12-34-56', '12345678']);
  expect([p.E20, p.J20, p.J52]).toEqual(['CC123', 'P-9', 50]);
  expect(p.C6).toBe('Leeds open day (Imperial)');
});

test('more lines than the form has go onto a second form; employees skip the student box', () => {
  let s = startTrip(emptyState(), 'Big trip', '2026-12-01', now, '');
  const tripId = s.trips[0].id;
  s = { ...s, profile: { ...s.profile, claimant: { fullName: 'A B', bankName: 'Monzo' } }, expenses: Array.from({ length: 8 }, (_, i) => w({ amountPence: 1000 + i, occurredAt: `2026-12-0${i + 1}T09:00:00Z`, merchant: 'Uber', category: 'Transport', tripId })) };
  const pages = e1Pages(claimsList(s, now)[0], s.profile);
  expect(pages).toHaveLength(2);
  expect(pages[1].C6).toBe('Big trip. Form 2 of 2');
  expect(pages[1].J13).toBe(10.06);
  expect(pages[0].M5).toBeUndefined();
});

describe('What was it?', () => {
  const { kindOf, setKind, sectionOf, expenseTypeOf } = jest.requireActual('@/domain/claimSections');
  const base = { id: 'k', amountPence: 2650, currency: 'GBP', occurredAt: '2026-12-08T10:00:00Z', merchantRaw: '', isWork: true, status: 'confirmed', confidence: 1, note: null, source: 'manual', items: [], createdAt: '2026-12-08T10:00:00Z' };
  const mk = (merchant: string, category: string, extra = {}) => ({ ...base, merchant, merchantRaw: merchant, category, ...extra });
  const st = (e: object) => ({ expenses: [e] }) as never;

  test('guesses from the shop', () => {
    expect(kindOf(mk('Uber', 'Transport'))).toBe('taxi');
    expect(kindOf(mk('Avanti West Coast', 'Travel'))).toBe('train');
    expect(kindOf(mk('TfL', 'Transport'))).toBe('bus');
    expect(kindOf(mk('Premier Inn', 'Travel'))).toBe('hotel');
    expect(kindOf(mk('Dishoom', 'Eating out'))).toBe('meal');
    expect(kindOf(mk('Ryman', 'Shopping'))).toBe('other');
    expect(kindOf(mk('Dishoom', 'Eating out', { guests: { name: 'A', organisation: 'B', count: 3, nonStaff: true } }))).toBe('guests');
  });

  test('picking one sets the form section, mode and type', () => {
    const tfl = mk('TfL', 'Transport');
    let s = setKind(st(tfl), 'k', 'taxi');
    expect(s.expenses[0].travel.mode).toBe('TAXI');
    expect(sectionOf(s.expenses[0])).toBe('travel');
    s = setKind(s, 'k', 'hotel');
    expect(sectionOf(s.expenses[0])).toBe('other');
    expect(expenseTypeOf(s.expenses[0])).toBe('HOTEL / SUBSISTENCE');
    s = setKind(s, 'k', 'guests');
    expect(sectionOf(s.expenses[0])).toBe('entertainment');
    expect(kindOf(s.expenses[0])).toBe('guests');
  });
});

test('a journey read from the receipt puts it in Travel', () => {
  const { sectionOf } = jest.requireActual('@/domain/claimSections');
  const e = { id: 'j', amountPence: 900, currency: 'GBP', occurredAt: '2026-12-08T10:00:00Z', merchant: 'Speedy Cars', merchantRaw: 'Speedy Cars', category: 'Other', isWork: true, status: 'confirmed', confidence: 1, note: null, source: 'receipt', items: [], createdAt: '2026-12-08T10:00:00Z' };
  expect(sectionOf(e)).toBe('other');
  expect(sectionOf({ ...e, travel: { from: 'Leeds station', to: 'Hotel' } })).toBe('travel');
});
