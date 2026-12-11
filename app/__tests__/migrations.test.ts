import { runMigrations } from '@/domain/migrations';
import { guessItemCategory } from '@/domain/itemCategories';
import { ukMerchants } from '@/domain/merchants';
import { CATEGORIES } from '@/domain/types';
import { emptyState, expense, item } from '../test-support/helpers';

test('Fitness is a category, with gyms and gym kit in it', () => {
  expect(CATEGORIES).toContain('Fitness');
  expect(ukMerchants.match('PUREGYM LTD LONDON')?.category).toBe('Fitness');
  expect(ukMerchants.match('VIRGIN ACTIVE CANARY WHARF')?.category).toBe('Fitness');
  expect(ukMerchants.match('CLASSPASS')?.category).toBe('Fitness');
  expect(guessItemCategory('Optimum whey protein 900g')).toBe('Fitness');
});

test('gym purchases already saved move to Fitness once, unless the person chose the category', () => {
  const gym = expense({ id: 'gym', amountPence: 2499, occurredAt: '2026-12-01T07:00:00Z', merchant: 'PureGym', merchantRaw: 'PUREGYM LTD', category: 'Entertainment' });
  const ruledGym = expense({ id: 'dl', amountPence: 9000, occurredAt: '2026-12-01T07:00:00Z', merchant: 'David Lloyd', merchantRaw: 'DAVID LLOYD', category: 'Entertainment' });
  const cinema = expense({ id: 'odeon', amountPence: 1200, occurredAt: '2026-12-02T19:00:00Z', merchant: 'Odeon', merchantRaw: 'ODEON', category: 'Entertainment' });
  const start = { ...emptyState(), rules: [{ merchant: 'David Lloyd', category: 'Entertainment', isWork: false }], expenses: [gym, ruledGym, cinema] };
  const s = runMigrations(start);
  expect(s.expenses.map((e) => e.category)).toEqual(['Fitness', 'Entertainment', 'Entertainment']);
  expect(s.migrations).toContain('2026-12-09-fitness');
  // Runs once: moving it back by hand sticks.
  const back = { ...s, expenses: s.expenses.map((e) => (e.id === 'gym' ? { ...e, category: 'Entertainment' } : e)) };
  expect(runMigrations(back).expenses[0].category).toBe('Entertainment');
});

test('saved receipts: discounts join their items, the total and Work/Mine choices stay', () => {
  const e = { ...expense({ id: 'r', amountPence: 963, occurredAt: '2026-12-09T12:00:00Z' }), items: [item('Peri Peri Drumsticks', 753), item('Discount', -75), item('Gate Still Water', 139), item('Discount', -14), item('Library Extra Yellow R', 178), item('Discount', -18)] };
  e.items[2] = { ...e.items[2], isWork: false };
  const s = runMigrations({ ...emptyState(), expenses: [e] });
  const r = s.expenses[0];
  expect(r.amountPence).toBe(963);
  expect(r.items.map((i) => [i.name, i.pricePence, i.offPence, i.isWork])).toEqual([
    ['Peri Peri Drumsticks', 678, 75, undefined], ['Gate Still Water', 125, 14, false], ['Library Extra Yellow R', 160, 18, undefined],
  ]);
  expect(r.items.reduce((t, i) => t + i.pricePence, 0)).toBe(963);
  expect(runMigrations(s)).toEqual(s);
});
