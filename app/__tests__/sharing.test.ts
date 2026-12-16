import { roundToFivePounds, sharedMonth, submissionKeyFor } from '@/domain/sharing';
import { AppState } from '@/domain/types';
import { emptyState, expense } from '../test-support/helpers';

const dec = { year: 2026, month: 12 };
const at = '2026-12-05T12:00:00Z';
const onboarded = () => ({ ...emptyState(), profile: { studentType: 'international' as const, city: 'London', shareTotals: true, onboardedAt: at } });

test('sharing is on by default for new users', () => {
  expect(emptyState().profile.shareTotals).toBe(true);
});
test('rounds to £5', () => {
  expect(roundToFivePounds(23249)).toBe(230);
  expect(roundToFivePounds(23250)).toBe(235);
});
test('shares only city, student type and rounded category totals', () => {
  const s = { ...onboarded(), expenses: [
    expense({ amountPence: 4620, occurredAt: at, category: 'Groceries', merchant: 'Lidl', note: 'weekly shop' }),
    expense({ amountPence: 1399, occurredAt: at, category: 'Eating out', merchant: 'Nando’s' }),
    expense({ amountPence: 9000, occurredAt: at, category: 'Travel', isWork: true }),
  ] };
  const shared = sharedMonth(s, dec);
  expect(shared).toEqual({ month: '2026-12', city: 'London', studentType: 'international',
    totals: [{ category: 'Groceries', pounds: 45 }, { category: 'Eating out', pounds: 15 }] });
  expect(JSON.stringify(shared)).not.toMatch(/Lidl|Nando|weekly|46\.20|4620/);
});
test('nothing is shared when switched off or before onboarding', () => {
  const s = { ...onboarded(), expenses: [expense({ amountPence: 4620, occurredAt: at, category: 'Groceries' })] };
  expect(sharedMonth({ ...s, profile: { ...s.profile, shareTotals: false } }, dec)).toBeNull();
  expect(sharedMonth({ ...s, profile: { ...s.profile, onboardedAt: null } }, dec)).toBeNull();
});

test('each month gets its own random key; old keys are forgotten', () => {
  let n = 0;
  const make = () => `key-${++n}`;
  let s: AppState = onboarded();
  let r = submissionKeyFor(s, { year: 2026, month: 10 }, make); s = r.state; expect(r.key).toBe('key-1');
  r = submissionKeyFor(s, { year: 2026, month: 10 }, make); expect(r.key).toBe('key-1');
  r = submissionKeyFor(s, { year: 2026, month: 11 }, make); s = r.state;
  r = submissionKeyFor(s, { year: 2026, month: 12 }, make); s = r.state;
  expect(s.submissionKeys).toEqual({ '2026-11': 'key-2', '2026-12': 'key-3' });
});
