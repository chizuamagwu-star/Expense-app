import { barsFor, byPence, customPeriod, insights, itemsIn, periodFor, periodLabel, purchasesAt, shiftPeriod, startPeriod, gridLines, allPurchasesAt, shopStats, visitNumber } from '@/domain/insights';
import { expense, item } from '../test-support/helpers';

test('periods: week Monday to Sunday, month, 3 months, year, custom', () => {
  expect(periodFor('week', '2026-12-06')).toEqual({ kind: 'week', from: '2026-11-30', to: '2026-12-06' });
  expect(periodFor('month', '2026-02-10')).toEqual({ kind: 'month', from: '2026-02-01', to: '2026-02-28' });
  expect(periodFor('quarter', '2027-01-15')).toEqual({ kind: 'quarter', from: '2026-11-01', to: '2027-01-31' });
  expect(periodFor('year', '2026-12-06')).toEqual({ kind: 'year', from: '2026-01-01', to: '2026-12-31' });
  expect(customPeriod('2026-12-06', '2026-11-02')).toEqual({ kind: 'custom', from: '2026-11-02', to: '2026-12-06' });
});

test('stepping periods back and forward', () => {
  expect(shiftPeriod(periodFor('week', '2026-12-06'), -1)).toEqual({ kind: 'week', from: '2026-11-23', to: '2026-11-29' });
  expect(shiftPeriod(periodFor('month', '2026-01-10'), -1)).toMatchObject({ from: '2025-12-01', to: '2025-12-31' });
  expect(shiftPeriod(periodFor('quarter', '2026-12-06'), 1)).toMatchObject({ from: '2027-01-01', to: '2027-03-31' });
  expect(shiftPeriod(customPeriod('2026-12-01', '2026-12-10'), -1)).toEqual({ kind: 'custom', from: '2026-11-21', to: '2026-11-30' });
});

test('labels read the UK way', () => {
  expect(periodLabel(periodFor('week', '2026-12-06'))).toBe('30 Nov – 6 Dec 2026');
  expect(periodLabel(periodFor('week', '2026-12-09'))).toBe('7 – 13 December');
  expect(periodLabel(periodFor('month', '2026-12-09'))).toBe('December 2026');
  expect(periodLabel(periodFor('quarter', '2026-12-09'))).toBe('October – December 2026');
  expect(periodLabel(periodFor('year', '2026-12-09'))).toBe('2026');
});

const list = [
  expense({ id: 't1', amountPence: 3000, occurredAt: '2026-12-01T10:00:00Z', merchant: 'Tesco', category: 'Groceries', items: [
    { ...item('Biscuits', 300), quantity: 3 }, item('Milk', 145), { ...item('Meal deal', 400, 'Eating out') },
  ] }),
  expense({ id: 't2', amountPence: 1000, occurredAt: '2026-12-03T10:00:00Z', merchant: 'Tesco', category: 'Groceries', items: [item('Biscuits', 100)] }),
  expense({ id: 'p', amountPence: 2000, occurredAt: '2026-12-04T19:00:00Z', merchant: 'Dishoom', category: 'Eating out' }),
  expense({ id: 'w', amountPence: 9000, occurredAt: '2026-12-04T09:00:00Z', merchant: 'Trainline', category: 'Travel', isWork: true }),
  expense({ id: 'old', amountPence: 1000, occurredAt: '2026-11-25T10:00:00Z', merchant: 'Pret', category: 'Eating out' }),
];

test('first-glance summary for a week', () => {
  const r = insights(list, periodFor('week', '2026-12-06'));
  expect(r.totalPence).toBe(6000);
  expect(r.previousPence).toBe(1000);
  expect(r.purchases).toBe(3);
  expect(r.categories.map((c) => [c.category, c.pence])).toEqual([['Groceries', 3600], ['Eating out', 2400]]);
  expect(r.categories[0].share).toBeCloseTo(0.6);
  expect(r.shops).toEqual([{ name: 'Tesco', count: 2, pence: 4000 }, { name: 'Dishoom', count: 1, pence: 2000 }]);
  expect(r.items[0]).toEqual({ key: 'biscuits', name: 'Biscuits', count: 4, pence: 400 });
  expect(r.changes).toEqual([{ category: 'Groceries', deltaPence: 3600 }, { category: 'Eating out', deltaPence: 1400 }]);
  expect(r.bars).toHaveLength(7);
  expect(r.bars.find((b) => b.from === '2026-12-04')?.pence).toBe(2000); // work left out
});

test('items in one category, ranked by count or money', () => {
  const p = periodFor('week', '2026-12-06');
  expect(itemsIn(list, p, 'Eating out').map((i) => i.name)).toEqual(['Meal deal']);
  expect(itemsIn(list, p, 'Groceries').sort(byPence).map((i) => [i.name, i.pence])).toEqual([['Biscuits', 400], ['Milk', 145]]);
  expect(purchasesAt(list, p, 'Tesco').map((e) => e.id)).toEqual(['t2', 't1']);
});

test('bars: weekdays for a week, weeks for a month, months for 3 months and a year, all labelled', () => {
  const week = barsFor(periodFor('week', '2026-12-06'), list);
  expect(week.map((b) => b.label)).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
  expect(week[1]).toMatchObject({ title: 'Tue 1 Dec', pence: 3000 });
  const month = barsFor(periodFor('month', '2026-12-06'), list);
  expect(month.map((b) => b.label)).toEqual(['1–7', '8–14', '15–21', '22–28', '29–31']);
  expect(month[0]).toMatchObject({ title: '1–7 Dec', pence: 6000 });
  const quarter = barsFor(periodFor('quarter', '2026-12-06'), list);
  expect(quarter.map((b) => b.label)).toEqual(['Oct', 'Nov', 'Dec']);
  expect(quarter[1]).toMatchObject({ title: 'November 2026', pence: 1000 });
  expect(barsFor(customPeriod('2026-11-28', '2026-12-03'), list).map((b) => b.label)).toEqual(['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu']);
  expect(barsFor(customPeriod('2026-11-20', '2026-12-03'), list)[0]).toMatchObject({ label: '20', title: 'Fri 20 Nov' });
  expect(barsFor(customPeriod('2026-11-24', '2026-12-10'), list).map((b) => b.label)).toEqual(['24 Nov', '1 Dec', '8 Dec']);
  const year = barsFor(periodFor('year', '2026-12-06'), list);
  expect(year.map((b) => b.label)).toHaveLength(12);
  expect(year[11]).toMatchObject({ label: 'Dec', pence: 6000 });
});

test('the Monday 9am notification opens last week', () => {
  expect(startPeriod('2026-12-07', 'last')).toEqual({ kind: 'week', from: '2026-11-30', to: '2026-12-06' });
  expect(startPeriod('2026-12-07')).toEqual({ kind: 'week', from: '2026-12-07', to: '2026-12-13' });
});

test('grid lines are round £ amounts reaching past the tallest bar', () => {
  expect(gridLines(0)).toEqual([0]);
  expect(gridLines(3000)).toEqual([0, 1000, 2000, 3000]);
  expect(gridLines(5450)).toEqual([0, 2000, 4000, 6000]);
  expect(gridLines(86700)).toEqual([0, 50000, 100000]);
});

test('a shop at a glance: purchases, total, average and categories', () => {
  const tesco = allPurchasesAt(list, 'Tesco');
  expect(tesco.map((e) => e.id)).toEqual(['t2', 't1']);
  const s = shopStats(tesco);
  expect(s).toMatchObject({ count: 2, totalPence: 4000, averagePence: 2000 });
  expect(s.categories.map((c) => [c.category, c.pence, Math.round(c.share * 100)])).toEqual([['Groceries', 3600, 90], ['Eating out', 400, 10]]);
  expect(shopStats([])).toEqual({ count: 0, totalPence: 0, averagePence: 0, categories: [] });
});

test('which visit to a shop a purchase was', () => {
  expect(visitNumber(list, list.find((e) => e.id === 't1')!)).toBe(1);
  expect(visitNumber(list, list.find((e) => e.id === 't2')!)).toBe(2);
});

test('"See where it went" opens Insights on that month', () => {
  expect(startPeriod('2026-12-10', undefined, '2026-12')).toEqual({ kind: 'month', from: '2026-12-01', to: '2026-12-31' });
  expect(startPeriod('2026-12-10', undefined, '2026-11')).toEqual({ kind: 'month', from: '2026-11-01', to: '2026-11-30' });
  expect(startPeriod('2026-12-10', undefined, 'nonsense').kind).toBe('week');
});
