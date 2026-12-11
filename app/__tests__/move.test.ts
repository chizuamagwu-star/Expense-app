import { hasSpending, isOldHost, isOldOrigin, readMove } from '@/domain/move';
import { emptyState, expense } from '../test-support/helpers';

test('knows the old address and its previews, nothing else', () => {
  expect(isOldHost('chizuamagwu-expense-app.expo.app')).toBe(true);
  expect(isOldHost('chizuamagwu-expense-app--abc123.expo.app')).toBe(true);
  expect(isOldHost('studentspend.expo.app')).toBe(false);
  expect(isOldHost('chizuamagwu-expense-app.expo.app.evil.com')).toBe(false);
  expect(isOldOrigin('https://chizuamagwu-expense-app.expo.app')).toBe(true);
  expect(isOldOrigin('http://chizuamagwu-expense-app.expo.app')).toBe(false);
});

test('a move package keeps all spending, turns reminders off, and rejects anything else', () => {
  const s = { ...emptyState(), reminderOn: true, expenses: [expense({ id: 'a', amountPence: 100, occurredAt: '2026-12-01T10:00:00Z' })] };
  const r = readMove({ kind: 'expense-app-move', version: 1, state: JSON.stringify(s), photos: { a: ['data:image/jpeg;base64,xx'] }, at: '' });
  expect(r?.state.expenses.map((e) => e.id)).toEqual(['a']);
  expect(r?.state.reminderOn).toBe(false);
  expect(r?.photos.a).toHaveLength(1);
  expect(hasSpending(r!.state)).toBe(true);
  expect(hasSpending(emptyState())).toBe(false);
  expect(readMove({ kind: 'other', state: '{}' })).toBeNull();
  expect(readMove(null)).toBeNull();
});
