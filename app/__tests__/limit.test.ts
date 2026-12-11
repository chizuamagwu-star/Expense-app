import { dueAlerts, limitStatus, limitTone, percentLeft, limitWarning, overallBudget, setOverallLimit, spentIn } from '@/domain/limit';
import { money } from '@/domain/money';
import { emptyState, expense } from '../test-support/helpers';

const dec = { year: 2026, month: 12 };
const day = (d: number) => new Date(`2026-12-${String(d).padStart(2, '0')}T12:00:00Z`);

test('works out what is left and a safe daily amount', () => {
  const s = limitStatus(money(150000), money(60000), dec, day(11));
  expect(s.left.pence).toBe(90000);
  expect(s.daysLeft).toBe(21);
  expect(s.safePerDay.pence).toBe(4285);
  expect(s.projected.pence).toBe(Math.floor((60000 * 31) / 11));
  expect(s.onCourseToGoOver).toBe(true);
});
test('leaves out work expenses and counts refunds', () => {
  const ex = [
    expense({ amountPence: 5000, occurredAt: day(2).toISOString() }),
    expense({ amountPence: 9000, occurredAt: day(3).toISOString(), isWork: true }),
    expense({ amountPence: -1000, occurredAt: day(4).toISOString() }),
    expense({ amountPence: 7000, occurredAt: '2026-11-30T12:00:00Z' }),
  ];
  expect(spentIn(ex, dec).pence).toBe(4000);
});
test('a limit carries into the next month', () => {
  const s = setOverallLimit(emptyState(), { year: 2026, month: 11 }, 100000, new Date('2026-11-02T12:00:00Z'));
  expect(overallBudget(s.budgets, dec)?.limitPence).toBe(100000);
});
test('85% then 100% pop-ups fire once each', () => {
  let s = setOverallLimit(emptyState(), dec, 10000, day(1));
  s = { ...s, expenses: [expense({ amountPence: 8500, occurredAt: day(2).toISOString() })] };
  let r = dueAlerts(s, day(26));
  expect(r.alerts.map((a) => a.kind)).toEqual(['reached85']);
  expect(r.alerts[0].body).toContain('£85.00 of £100.00');
  r = dueAlerts(r.state, day(26));
  expect(r.alerts).toEqual([]);
  s = { ...r.state, expenses: [...r.state.expenses, expense({ amountPence: 2000, occurredAt: day(26).toISOString() })] };
  r = dueAlerts(s, day(27));
  expect(r.alerts.map((a) => a.kind)).toEqual(['reached100']);
});
test('pace warning only mid-month', () => {
  let s = setOverallLimit(emptyState(), dec, 10000, day(1));
  s = { ...s, expenses: [expense({ amountPence: 4000, occurredAt: day(1).toISOString() })] };
  expect(dueAlerts(s, day(3)).alerts).toEqual([]);
  expect(dueAlerts(s, day(10)).alerts.map((a) => a.kind)).toEqual(['onPace']);
});
test('raising the limit re-arms alerts', () => {
  let s = setOverallLimit(emptyState(), dec, 10000, day(1));
  s = { ...s, expenses: [expense({ amountPence: 8500, occurredAt: day(2).toISOString() })] };
  s = dueAlerts(s, day(26)).state;
  s = setOverallLimit(s, dec, 20000, day(26));
  expect(overallBudget(s.budgets, dec)?.alert80Sent).toBe(false);
});

test('a warning line under the spending, no notifications', () => {
  expect(limitWarning(limitStatus(money(10000), money(2000), dec, day(20)), 20)).toBeNull();
  expect(limitWarning(limitStatus(money(10000), money(4000), dec, day(3)), 3)).toBeNull();
  expect(limitWarning(limitStatus(money(10000), money(4000), dec, day(10)), 10)?.text).toBe("At this pace you'll spend about £124.00 this month.");
  expect(limitWarning(limitStatus(money(10000), money(8500), dec, day(26)), 26)?.text).toContain("You've used 85% of your limit");
  expect(limitWarning(limitStatus(money(10000), money(11250), dec, day(27)), 27)).toEqual({ tone: 'over', text: "You're £12.50 over your limit this month." });
});

test('colours: amber at 60% spent, red at 85%', () => {
  expect(limitTone(0.59)).toBe('ok');
  expect(limitTone(0.6)).toBe('amber');
  expect(limitTone(0.849)).toBe('amber');
  expect(limitTone(0.85)).toBe('red');
  expect(limitTone(1.2)).toBe('red');
});
test('percentage left', () => {
  expect(percentLeft(limitStatus(money(25000), money(3500), dec, day(6)))).toBe(86);
  expect(percentLeft(limitStatus(money(25000), money(30000), dec, day(6)))).toBe(0);
});
test('no pop-up between 60% and 85%', () => {
  let s = setOverallLimit(emptyState(), dec, 10000, day(1));
  s = { ...s, expenses: [expense({ amountPence: 7000, occurredAt: day(2).toISOString() })] };
  expect(dueAlerts(s, day(26)).alerts).toEqual([]);
});
