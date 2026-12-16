import { insights, itemsIn, periodFor } from '@/domain/insights';
import { spentIn } from '@/domain/limit';
import {
  claimEmail, claimStage, claimVat, deleteClaim, eveningReminder, openClaims, moveItemToPersonal, moveItemToWork,
  activeTrip, allLinesWork, claimCsv, claimStatus, claimHtml, claimsList, deleteTrip, endTrip, markPaid, markSent, personalOnly,
  openingView, personalPence, placeNew, setLineWork, setPurchaseWork, startTrip, syncTrips, tripDays, tripSpendsOn, unpaidClaims, usuallyPersonal, workInsights, workOnly, workPence,
} from '@/domain/work';
import { emptyState, expense, item } from '../test-support/helpers';

const now = new Date('2026-12-09T18:00:00Z');
const shop = expense({ id: 'shop', amountPence: 3090, occurredAt: '2026-12-08T17:00:00Z', merchant: 'Tesco', category: 'Groceries', items: [
  item('Sandwich', 340), item('Water 1.5L', 150), item('Marlboro cigarettes 20', 1250), item('Notebook', 1350),
] });
const train = expense({ id: 'train', amountPence: 4500, occurredAt: '2026-12-08T07:00:00Z', merchant: 'Avanti', category: 'Travel' });
const before = expense({ id: 'before', amountPence: 600, occurredAt: '2026-12-06T12:00:00Z', merchant: 'Pret', category: 'Eating out' });
const rent = { ...expense({ id: 'rent', amountPence: 50000, occurredAt: '2026-12-08T09:00:00Z', merchant: 'Rent', category: 'Bills' }), note: 'Regular bill' };
const base = { ...emptyState(), expenses: [shop, train, before, rent] };

test('cigarettes and alcohol start as Mine on a work purchase', () => {
  expect(usuallyPersonal('Marlboro cigarettes 20')).toBe(true);
  expect(usuallyPersonal('Stella lager 4x440ml')).toBe(true);
  expect(usuallyPersonal('Ginger biscuits')).toBe(false);
  const w = setPurchaseWork(shop, true);
  expect(w.items.map((i) => i.isWork)).toEqual([undefined, undefined, false, undefined]);
  expect(workPence(w)).toBe(1840);
  expect(personalPence(w)).toBe(1250);
  expect(workPence(w) + personalPence(w)).toBe(shop.amountPence);
  expect(personalPence(setPurchaseWork(w, false))).toBe(3090);
});

test('a trip makes its purchases work, once, and leaves bills alone', () => {
  let s = startTrip(base, 'Manchester client visit', '2026-12-08', now);
  const trip = activeTrip(s, now)!;
  expect(trip).toMatchObject({ name: 'Manchester client visit', from: '2026-12-08', to: null });
  const byId = (id: string) => s.expenses.find((e) => e.id === id)!;
  expect([byId('shop').isWork, byId('train').isWork, byId('before').isWork, byId('rent').isWork]).toEqual([true, true, false, false]);
  // Switched back to personal: it stays personal.
  s = { ...s, expenses: s.expenses.map((e) => (e.id === 'train' ? setPurchaseWork(e, false) : e)) };
  s = syncTrips(s, now);
  expect(byId('train').isWork).toBe(false);
  expect(tripSpendsOn(s, '2026-12-08').map((e) => e.id).sort()).toEqual(['shop', 'train']);
  s = endTrip(s, trip.id, now);
  expect(activeTrip(s, new Date('2026-12-10T10:00:00Z'))).toBeNull();
  // Something bought after the trip ended is your own.
  s = syncTrips({ ...s, expenses: [...s.expenses, expense({ id: 'later', amountPence: 300, occurredAt: '2026-12-10T10:00:00Z' })] }, new Date('2026-12-10T12:00:00Z'));
  expect(s.expenses.find((e) => e.id === 'later')!.isWork).toBe(false);
  // Deleting the trip gives everything back.
  s = deleteTrip(s, trip.id);
  expect(s.expenses.some((e) => e.isWork)).toBe(false);
});

test('several claims can be open at once; new work spending goes on the one you pick', () => {
  let s = startTrip(base, 'Leeds', '2026-12-01', new Date('2026-12-01T09:00:00Z'));
  s = startTrip(s, 'Award lunch', null, now, ' Westminster Business School ');
  expect(s.trips.map((t) => [t.name, t.to, t.dated, t.payer])).toEqual([['Leeds', null, true, undefined], ['Award lunch', null, false, 'Westminster Business School']]);
  expect(openClaims(s, now).map((t) => t.name)).toEqual(['Award lunch', 'Leeds']);
  const add = (st: typeof s, id: string, at: string) => placeNew(st, { ...st, view: 'work', expenses: [...st.expenses, expense({ id, amountPence: 1000, occurredAt: at })] }, now);
  // The newest claim is picked to start with, and an undated claim takes any date.
  let t = add(s, 'a', '2026-11-30T12:00:00Z');
  expect(t.expenses.find((e) => e.id === 'a')).toMatchObject({ isWork: true, tripId: s.addTo });
  t = add({ ...s, addTo: s.trips[0].id }, 'b', '2026-12-09T12:00:00Z');
  expect(t.expenses.find((e) => e.id === 'b')!.tripId).toBe(s.trips[0].id);
  t = add({ ...s, addTo: 'month' }, 'c', '2026-12-09T12:00:00Z');
  expect(t.expenses.find((e) => e.id === 'c')).toMatchObject({ isWork: true, tripId: null });
  // Closing the picked claim falls back to the newest one still open.
  s = endTrip(s, s.addTo!, now);
  expect(s.addTo).toBeNull();
  expect(activeTrip(s, now)!.name).toBe('Leeds');
});

test('an undated claim still opens the app on Work, but the 10pm reminder stays the usual one', () => {
  const s = startTrip(base, 'Client dinner', null, now);
  expect(openingView(s, now)).toBe('work');
  expect(eveningReminder(s, new Date('2026-12-09T22:00:00Z')).url).toBe('/');
  expect(s.expenses.some((e) => e.tripId)).toBe(false);
});

test('only your part counts in your limit and Insights', () => {
  const s = startTrip(base, 'Manchester', '2026-12-08', now);
  const mine = personalOnly(s.expenses);
  expect(mine.find((e) => e.id === 'shop')!).toMatchObject({ amountPence: 1250, isWork: false });
  expect(mine.find((e) => e.id === 'shop')!.items.map((i) => i.name)).toEqual(['Marlboro cigarettes 20']);
  expect(mine.some((e) => e.id === 'train')).toBe(false);
  expect(spentIn(s.expenses, { year: 2026, month: 12 }).pence).toBe(600 + 50000 + 1250);
  expect(insights(s.expenses, periodFor('week', '2026-12-09')).totalPence).toBe(50000 + 1250);
});

test('Work/Mine per line and "everything except"', () => {
  let s = startTrip(base, 'Manchester', '2026-12-08', now);
  const notebook = s.expenses.find((e) => e.id === 'shop')!.items[3];
  s = setLineWork(s, 'shop', notebook.id, false);
  expect(workPence(s.expenses.find((e) => e.id === 'shop')!)).toBe(490);
  s = allLinesWork(s, 'shop');
  expect(workPence(s.expenses.find((e) => e.id === 'shop')!)).toBe(3090);
});

test('claims: one per trip and one per month for one-off work spends, sent and paid', () => {
  let s = startTrip(base, 'Manchester client visit', '2026-12-08', now);
  const oneOff = { ...expense({ id: 'lunch', amountPence: 2400, occurredAt: '2026-11-20T13:00:00Z', merchant: 'Dishoom', category: 'Eating out' }), isWork: true, tripId: null };
  s = { ...s, expenses: [...s.expenses, oneOff] };
  const [trip, nov] = claimsList(s, now);
  expect(trip).toMatchObject({ name: 'Manchester client visit', totalPence: 1840 + 4500, personalPence: 1250, ongoing: true, sentAt: null });
  expect(trip.lines.map((l) => l.expense.id)).toEqual(['train', 'shop']);
  expect(nov).toMatchObject({ name: 'Other work spending, November 2026', totalPence: 2400 });
  expect(claimStatus(trip)).toBe('Still open');
  expect(claimStatus(nov)).toBe('Ready to send');
  s = markSent(s, trip.key, now);
  expect(claimStatus(claimsList(s, now)[0])).toBe('Sent 9 Dec · waiting to be paid');
  expect(unpaidClaims(s, new Date('2026-12-22T18:00:00Z'))).toHaveLength(0);
  expect(unpaidClaims(s, new Date('2026-12-23T18:00:00Z')).map((c) => c.name)).toEqual(['Manchester client visit']);
  s = markPaid(s, trip.key, true, new Date('2026-12-23T18:00:00Z'));
  expect(unpaidClaims(s, new Date('2026-12-30T18:00:00Z'))).toHaveLength(0);
  expect(claimStatus(claimsList(s, now)[0])).toBe('✓ Paid back 23 Dec');
});

test('the claim document lists only claimed items and never names personal ones', () => {
  const s = startTrip(base, 'Manchester <visit>', '2026-12-08', now);
  const c = claimsList(s, now)[0];
  const html = claimHtml(c, { shop: ['data:image/jpeg;base64,AAAA'] }, 'Chi');
  expect(html).toContain('Manchester &lt;visit&gt;');
  expect(html).toContain('Sandwich');
  expect(html).not.toMatch(/Marlboro|cigarette/i);
  expect(html).toContain('1 personal item (£12.50) paid personally, not claimed');
  expect(html).toContain('£63.40');
  expect(html).toContain('data:image/jpeg;base64,AAAA');
  expect(html).toContain('1 purchase has no receipt photo');
  const csv = claimCsv(c).split('\n');
  expect(csv[0]).toBe('Date,Shop,Category,What,Claimed (£),VAT in claimed (£),Supplier VAT no.,Receipt total (£),Paid personally (£)');
  expect(csv[2]).toBe('2026-12-08,Tesco,Groceries,Sandwich; Water 1.5L; Notebook,18.40,,,30.90,12.50');
  expect(csv[3]).toBe(',,,Total,63.40,,,,');
  expect(claimCsv(c)).not.toMatch(/Marlboro/);
});

test('new spending goes to the side you are on', () => {
  let s = startTrip(base, 'Manchester', '2026-12-08', now);
  const add = (st: typeof s, id: string, view: 'personal' | 'work') => placeNew(st, { ...st, view, expenses: [...st.expenses, expense({ id, amountPence: 900, occurredAt: '2026-12-09T20:00:00Z', items: [item('Wine', 900)] })] }, now);
  s = add(s, 'dinner', 'personal');
  expect(s.expenses.find((e) => e.id === 'dinner')).toMatchObject({ isWork: false, tripId: null });
  s = syncTrips(s, now);
  expect(s.expenses.find((e) => e.id === 'dinner')!.isWork).toBe(false); // the trip never takes it
  s = add(s, 'taxi', 'work');
  expect(s.expenses.find((e) => e.id === 'taxi')).toMatchObject({ isWork: true, tripId: s.trips[0].id });
  expect(workPence(s.expenses.find((e) => e.id === 'taxi')!)).toBe(0); // wine starts as Mine
  // With no trip going: Work makes a one-off work spend, Personal leaves it for a backdated trip to pick up.
  const plain = { ...emptyState() };
  const w = placeNew(plain, { ...plain, view: 'work' as const, expenses: [expense({ id: 'x', amountPence: 500, occurredAt: '2026-12-09T09:00:00Z' })] }, now);
  expect(w.expenses[0]).toMatchObject({ isWork: true, tripId: null });
  const p = placeNew(plain, { ...plain, expenses: [expense({ id: 'y', amountPence: 500, occurredAt: '2026-12-09T09:00:00Z' })] }, now);
  expect(p.expenses[0].tripId).toBeUndefined();
});

test('opens on Work during a trip; trip days newest first', () => {
  expect(openingView(base, now)).toBe('personal');
  const s = startTrip(base, 'Manchester', '2026-12-08', now);
  expect(openingView(s, now)).toBe('work');
  expect(tripDays(s, s.trips[0].id).map((d) => [d.day, d.workPence, d.expenses.map((e) => e.id)])).toEqual([['2026-12-08', 4500 + 1840, ['train', 'shop']]]);
});

test('work insights: totals, categories, shops, trips, owed and paid back', () => {
  let s = startTrip(base, 'Manchester', '2026-12-08', now);
  s = { ...s, expenses: [...s.expenses, { ...expense({ id: 'lunch', amountPence: 2400, occurredAt: '2026-12-02T13:00:00Z', merchant: 'Dishoom', category: 'Eating out' }), isWork: true, tripId: null }] };
  let r = workInsights(s, '2026-12-01', '2026-12-31', now);
  expect(r).toMatchObject({ totalPence: 1840 + 4500 + 2400, owedPence: 8740, paidBackPence: 0 });
  expect(r.categories.map((c) => [c.category, c.pence])).toEqual([['Travel', 4500], ['Eating out', 2400], ['Groceries', 1840]]);
  expect(r.trips).toEqual([{ key: `trip:${s.trips[0].id}`, name: 'Manchester', pence: 6340 }]);
  expect(r.shops[0]).toEqual({ name: 'Avanti', pence: 4500, count: 1 });
  s = markPaid(markSent(s, `trip:${s.trips[0].id}`, now), `trip:${s.trips[0].id}`, true, now);
  r = workInsights(s, '2026-12-01', '2026-12-31', now);
  expect([r.owedPence, r.paidBackPence]).toEqual([2400, 6340]);
});

test('work items for the Work side of Insights', () => {
  const s = startTrip(base, 'Manchester', '2026-12-08', now);
  const w = workOnly(s.expenses);
  expect(w.map((e) => [e.id, e.amountPence])).toEqual([['shop', 1840], ['train', 4500]]);
  expect(itemsIn(w, periodFor('week', '2026-12-09')).map((i) => i.name)).toEqual(['Sandwich', 'Water 1.5L', 'Notebook']);
  expect(insights(w, periodFor('week', '2026-12-09')).totalPence).toBe(6340);
});

test('the 10pm reminder asks about the trip on trip days and opens the Work side', () => {
  const s = { ...emptyState(), trips: [{ id: 't1', name: 'Leeds visit', from: '2026-12-08', to: '2026-12-09' }] };
  expect(eveningReminder(s, new Date('2026-12-09T22:00:00Z'))).toMatchObject({ title: "Check today's trip spends", url: '/?side=work' });
  expect(eveningReminder(s, new Date('2026-12-10T22:00:00Z'))).toMatchObject({ title: 'Did you forget anything today?', url: '/' });
  const open = { ...s, trips: [{ id: 't2', name: 'Paris', from: '2026-12-10', to: null }] };
  expect(eveningReminder(open, new Date('2026-12-12T22:00:00Z')).body).toContain('Paris');
});

test('the claim document says who it is to, and leaves dates out of an undated claim', () => {
  const s = startTrip(base, 'Award lunch', null, now, 'Westminster <Business> School');
  const html = claimHtml(claimsList(s, now).find((c) => c.name === 'Award lunch')!, {}, 'Chi');
  expect(html).toContain('Claim to: Westminster &lt;Business&gt; School');
  expect(html).toMatch(/Chi · 0 purchases/);
});

test('moving single items between your own spending and work', () => {
  let s = startTrip(base, 'Leeds', '2026-12-08', now);
  s = { ...s, expenses: [...s.expenses, { ...expense({ id: 'p', amountPence: 1000, occurredAt: '2026-12-01T12:00:00Z' }), tripId: null, items: [item('Pens', 400), item('Crisps', 600)] }] };
  const pens = s.expenses.find((e) => e.id === 'p')!.items[0].id;
  s = moveItemToWork(s, 'p', pens, now);
  let p = s.expenses.find((e) => e.id === 'p')!;
  expect([p.isWork, p.tripId, workPence(p), personalPence(p)]).toEqual([true, s.trips[0].id, 400, 600]);
  s = moveItemToPersonal(s, 'p', pens);
  p = s.expenses.find((e) => e.id === 'p')!;
  expect([p.isWork, p.tripId, personalPence(p)]).toEqual([false, null, 1000]);
});

test('claims: a status tag, VAT on the claimed part, and delete keeps the purchases as your own', () => {
  let s = startTrip(base, 'Manchester', '2026-12-08', now);
  s = { ...s, expenses: s.expenses.map((e) => (e.id === 'train' ? { ...e, vatPence: 750 } : e)) };
  let c = claimsList(s, now)[0];
  expect(claimStage(c, now)).toEqual({ label: 'Open', tone: 'open' });
  expect(claimVat(c.lines.find((l) => l.expense.id === 'train')!)).toBe(750);
  expect(claimCsv(c)).toContain('VAT in claimed');
  s = endTrip(s, s.trips[0].id, now);
  expect(claimStage(claimsList(s, now)[0], now).label).toBe('Ready to send');
  s = markSent(s, c.key, now);
  expect(claimStage(claimsList(s, now)[0], new Date('2026-12-25T12:00:00Z')).label).toBe('Sent 15 days ago · waiting');
  s = deleteClaim(s, c.key);
  expect(s.trips).toHaveLength(0);
  expect(s.claims[c.key]).toBeUndefined();
  expect(s.expenses.every((e) => !e.isWork)).toBe(true);
  // "Other work spending" for a month: those purchases go back to personal too.
  const oneOff = { ...expense({ id: 'lunch', amountPence: 2400, occurredAt: '2026-11-20T13:00:00Z' }), isWork: true, tripId: null };
  s = { ...s, expenses: [...s.expenses, oneOff] };
  c = claimsList(s, now)[0];
  expect(c.key).toBe('month:2026-11');
  expect(deleteClaim(s, c.key).expenses.find((e) => e.id === 'lunch')!.isWork).toBe(false);
});

test('the claim email has a clear subject and never names personal items', () => {
  const s = startTrip(base, 'Manchester', '2026-12-08', now, 'Company');
  const m = claimEmail(claimsList(s, now)[0], 'Chi');
  expect(m.subject).toBe('Expense claim: Manchester, £63.40');
  expect(m.body).toContain('for Company');
  expect(m.body).toContain('Total to pay back: £63.40');
  expect(m.body).not.toMatch(/Marlboro/);
  expect(m.body.endsWith('Chi')).toBe(true);
});

describe('claim status and missing photos', () => {
  const { claimStatus, missingPhotos } = jest.requireActual('@/domain/work');
  const line = (id: string, extra = {}) => ({ expense: { id, source: 'receipt', merchant: id, ...extra }, workPence: 100, personalPence: 0, workItems: [], personalCount: 0, section: 'other' });
  test('sent claims say how long they have waited', () => {
    const c = { paidAt: null, sentAt: '2026-12-03T10:00:00Z', ongoing: false, lines: [] };
    expect(claimStatus(c, new Date('2026-12-08T12:00:00Z'))).toBe('Sent 3 Dec · waiting 5 days');
    expect(claimStatus(c, new Date('2026-12-04T12:00:00Z'))).toBe('Sent 3 Dec · waiting 1 day');
    expect(claimStatus({ ...c, sentAt: null })).toBe('Ready to send');
  });
  test('purchases without a receipt photo, mileage excluded', () => {
    const c = { lines: [line('a', { photoCount: 1 }), line('b'), line('m', { source: 'mileage' })] };
    expect(missingPhotos(c).map((l: { expense: { id: string } }) => l.expense.id)).toEqual(['b']);
  });
});
