import { addBill, eveningOf, upcomingReminders, addDueBills, addForgotten, addTypedForgotten, answerCheckIn, checkInDue, nextDueDay, usualFor } from '@/domain/checkIn';
import { emptyState, expense } from '../test-support/helpers';
import { AppState } from '@/domain/types';

const user = (): AppState => ({ ...emptyState(), profile: { ...emptyState().profile, onboardedAt: '2026-12-01T10:00:00Z' } });

test('asks about today from 10pm, about yesterday before then if unanswered', () => {
  const s = user();
  expect(checkInDue(s, new Date('2026-12-06T22:05:00Z'))).toEqual({ day: '2026-12-06', when: 'today' });
  expect(checkInDue(s, new Date('2026-12-07T08:00:00Z'))).toEqual({ day: '2026-12-06', when: 'yesterday' });
  expect(checkInDue(answerCheckIn(s, '2026-12-06'), new Date('2026-12-07T08:00:00Z'))).toBeNull();
  expect(checkInDue(answerCheckIn(s, '2026-12-06'), new Date('2026-12-06T23:00:00Z'))).toBeNull();
  // not before they started, and not before onboarding
  expect(checkInDue(s, new Date('2026-12-01T09:00:00Z'))).toBeNull();
  expect(checkInDue(emptyState(), new Date('2026-12-06T22:30:00Z'))).toBeNull();
  // summer time: 21:30 UTC is 22:30 in London
  expect(checkInDue(s, new Date('2027-06-10T21:30:00Z'))).toEqual({ day: '2027-06-10', when: 'today' });
});

test('suggests the usual amount and remembers what was added', () => {
  let s = { ...user(), expenses: [
    expense({ amountPence: 560, merchant: 'TfL', category: 'Transport', occurredAt: '2026-12-02T09:00:00Z' }),
    expense({ amountPence: 520, merchant: 'TfL', category: 'Transport', occurredAt: '2026-12-03T09:00:00Z' }),
    expense({ amountPence: 600, merchant: 'TfL', category: 'Transport', occurredAt: '2026-12-04T09:00:00Z' }),
    expense({ amountPence: 2500, merchant: 'Trainline', category: 'Transport', occurredAt: '2026-12-04T09:00:00Z' }),
  ] };
  const now = new Date('2026-12-06T22:30:00Z');
  expect(usualFor(s, 'transport', now)).toEqual({ merchant: 'TfL', pence: 560 });
  expect(usualFor(s, 'coffee', now)).toBeNull();
  s = addForgotten(s, '2026-12-06', 'coffee', 340, 'Pret');
  const coffee = s.expenses[s.expenses.length - 1];
  expect(coffee).toMatchObject({ amountPence: 340, category: 'Eating out', merchant: 'Pret A Manger' });
  expect(coffee.occurredAt.slice(0, 10)).toBe('2026-12-06');
  expect(usualFor(s, 'coffee', now)).toEqual({ merchant: 'Pret', pence: 340 });
  expect(s.checkIns['2026-12-06']).toBe(true);
});

test('something else: one typed line', () => {
  const r = addTypedForgotten(user(), '2026-12-05', 'haircut 12');
  expect(r.error).toBeNull();
  expect(r.state.expenses[0]).toMatchObject({ amountPence: 1200 });
  expect(r.state.expenses[0].occurredAt.slice(0, 10)).toBe('2026-12-05');
  expect(addTypedForgotten(user(), '2026-12-05', 'haircut').error).toMatch(/amount/);
});

test('regular bills add themselves on their day, once, starting from the next due day', () => {
  expect(nextDueDay(1, '2026-12-06')).toBe('2027-01-01');
  expect(nextDueDay(6, '2026-12-06')).toBe('2026-12-06');
  expect(nextDueDay(31, '2027-02-10')).toBe('2027-02-28');
  let s = addBill(user(), { name: 'Phone', amountPence: 1500, dayOfMonth: 1, category: 'Bills' }, new Date('2026-12-06T10:00:00Z'));
  expect(s.expenses).toHaveLength(0); // December's was already paid
  s = addDueBills(s, new Date('2026-12-31T10:00:00Z'));
  expect(s.expenses).toHaveLength(0);
  s = addDueBills(s, new Date('2027-01-01T10:00:00Z'));
  expect(s.expenses).toHaveLength(1);
  expect(s.expenses[0]).toMatchObject({ amountPence: 1500, merchant: 'Phone', category: 'Bills' });
  expect(addDueBills(s, new Date('2027-01-15T10:00:00Z')).expenses).toHaveLength(1);
  // a bill due today is added straight away
  const rent = addBill(user(), { name: 'Rent', amountPence: 80000, dayOfMonth: 6, category: 'Bills' }, new Date('2026-12-06T10:00:00Z'));
  expect(rent.expenses).toHaveLength(1);
});

test('10pm reminders: next three unanswered evenings, London time all year', () => {
  expect(eveningOf('2026-12-06').toISOString()).toBe('2026-12-06T22:00:00.000Z');
  expect(eveningOf('2027-06-10').toISOString()).toBe('2027-06-10T21:00:00.000Z');
  const s = answerCheckIn(user(), '2026-12-07');
  expect(upcomingReminders(s, new Date('2026-12-06T20:00:00Z')).map((d) => d.toISOString().slice(0, 10)))
    .toEqual(['2026-12-06', '2026-12-08', '2026-12-09']);
  expect(upcomingReminders(s, new Date('2026-12-06T22:30:00Z'))[0].toISOString().slice(0, 10)).toBe('2026-12-08');
});
