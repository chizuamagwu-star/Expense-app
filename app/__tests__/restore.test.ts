import { emptyState, restoreState } from '@/domain/types';

test('data from an older version is kept, new parts start empty', () => {
  // Saved before trips, claims, bills or reminders existed.
  const old = { version: 1, profile: { studentType: 'international', city: 'London', shareTotals: false, onboardedAt: '2026-12-01T10:00:00Z' },
    submissionKeys: {}, expenses: [{ id: 'a', amountPence: 450 }], rules: [], budgets: [{ monthKey: '2026-12', category: null, limitPence: 25000 }], groceries: [], groceryRemoved: {} };
  const s = restoreState(JSON.stringify(old));
  expect(s.expenses).toEqual([{ id: 'a', amountPence: 450 }]);
  expect(s.budgets[0].limitPence).toBe(25000);
  expect(s.profile).toMatchObject({ studentType: 'international', shareTotals: false });
  expect(s.trips).toEqual([]);
  expect(s.claims).toEqual({});
  expect(s.bills).toEqual([]);
  expect(s.itemRules).toEqual({});
  expect(restoreState(null)).toEqual(emptyState());
});
