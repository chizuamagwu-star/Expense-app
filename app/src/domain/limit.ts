import { format, money, Money } from './money';
import { daysInMonth, Month, monthKey, monthOf, compareMonths, parseMonthKey, ukDateParts } from './month';
import { AppState, Budget, Category, Expense } from './types';
import { personalOnly } from './work';

export type LimitStatus = {
  month: Month;
  limit: Money;
  spent: Money;
  /** Negative when over the limit. */
  left: Money;
  daysInMonth: number;
  /** Days left including today. */
  daysLeft: number;
  /** What can be spent per remaining day to finish on the limit. Zero when over. */
  safePerDay: Money;
  /** Spent so far ÷ days elapsed × days in month. */
  projected: Money;
  /** Share of the limit spent, e.g. 0.8 for 80%. Can exceed 1. */
  fraction: number;
  isOver: boolean;
  onCourseToGoOver: boolean;
};

/** The top card turns amber at 60% spent and red at 85% (Chizu, 2026-12-06). The pop-up comes at red and at 100%. */
export const AMBER_AT = 0.6;
export const RED_AT = 0.85;

export function limitTone(fraction: number): 'ok' | 'amber' | 'red' {
  return fraction >= RED_AT ? 'red' : fraction >= AMBER_AT ? 'amber' : 'ok';
}

/** Whole per cent of the limit still left, never below 0. £35 of £250 spent leaves 86%. */
export function percentLeft(s: LimitStatus): number {
  if (s.limit.pence <= 0) return 0;
  return Math.max(0, Math.floor(((s.limit.pence - s.spent.pence) / s.limit.pence) * 100));
}

export type LimitAlert = { kind: 'reached85' | 'reached100' | 'onPace'; title: string; body: string; status: LimitStatus };

/** The pace warning only fires on these days: earlier is too noisy, later is covered by 80% and 100%. */
export const PACE_WARNING_DAYS = { from: 8, to: 24 };

export function limitStatus(limit: Money, spent: Money, month: Month, now: Date): LimitStatus {
  const days = daysInMonth(month);
  const nowMonth = monthOf(now);
  const cmp = compareMonths(nowMonth, month);
  const today = cmp < 0 ? 0 : cmp > 0 ? days + 1 : ukDateParts(now).day;
  const daysLeft = Math.max(days - today + 1, 0);
  const elapsed = Math.min(Math.max(today, 1), days);
  const leftPence = limit.pence - spent.pence;
  const safe = daysLeft > 0 && leftPence > 0 ? Math.floor(leftPence / daysLeft) : 0;
  const projected = Math.floor((spent.pence * days) / elapsed);
  return {
    month, limit, spent,
    left: money(leftPence, limit.currency),
    daysInMonth: days, daysLeft,
    safePerDay: money(safe, limit.currency),
    projected: money(projected, spent.currency),
    fraction: limit.pence > 0 ? spent.pence / limit.pence : 0,
    isOver: spent.pence > limit.pence,
    onCourseToGoOver: projected > limit.pence,
  };
}

export function expensesIn(expenses: Expense[], month: Month): Expense[] {
  return expenses.filter((e) => compareMonths(monthOf(new Date(e.occurredAt)), month) === 0);
}

/** Spending that counts against the limit: work expenses are left out, refunds reduce it. */
export function spentIn(expenses: Expense[], month: Month, category: Category | null = null): Money {
  const pence = expensesIn(personalOnly(expenses), month)
    .filter((e) => (category === null || e.category === category))
    .reduce((t, e) => t + e.amountPence, 0);
  return money(pence);
}

/** This month's overall limit; an earlier month's limit carries forward. */
export function overallBudget(budgets: Budget[], month: Month): Budget | null {
  const key = monthKey(month);
  const overall = budgets.filter((b) => b.category === null);
  const exact = overall.find((b) => b.monthKey === key);
  if (exact) return exact;
  const earlier = overall
    .filter((b) => { const m = parseMonthKey(b.monthKey); return m !== null && compareMonths(m, month) < 0; })
    .sort((a, b) => b.monthKey.localeCompare(a.monthKey))[0];
  return earlier ? { ...earlier, monthKey: key, alert80Sent: false, alert100Sent: false, alertPaceSent: false } : null;
}

/** Sets a month's overall limit. Alerts that no longer apply can fire again. */
export function setOverallLimit(state: AppState, month: Month, limitPence: number, now: Date): AppState {
  const key = monthKey(month);
  const existing = state.budgets.find((b) => b.category === null && b.monthKey === key);
  const base: Budget = existing ?? { monthKey: key, category: null, limitPence, currency: 'GBP', alert80Sent: false, alert100Sent: false, alertPaceSent: false };
  const status = limitStatus(money(limitPence), spentIn(state.expenses, month), month, now);
  const updated: Budget = {
    ...base,
    limitPence,
    alert80Sent: base.alert80Sent && status.fraction >= RED_AT,
    alert100Sent: base.alert100Sent && status.fraction >= 1,
    alertPaceSent: base.alertPaceSent && status.onCourseToGoOver,
  };
  const others = state.budgets.filter((b) => !(b.category === null && b.monthKey === key));
  return { ...state, budgets: [...others, updated] };
}

function alertFor(kind: LimitAlert['kind'], s: LimitStatus): LimitAlert {
  const days = `${s.daysLeft} ${s.daysLeft === 1 ? 'day' : 'days'}`;
  switch (kind) {
    case 'reached85':
      return { kind, status: s, title: `${Math.floor(s.fraction * 100)}% of your limit used`, body: `You've spent ${format(s.spent)} of ${format(s.limit)}, with ${days} to go. About ${format(s.safePerDay)} a day keeps you on track.` };
    case 'reached100':
      return { kind, status: s, title: "You've reached your limit", body: `You've spent ${format(s.spent)} against your ${format(s.limit)} limit this month.` };
    case 'onPace':
      return { kind, status: s, title: 'On course to go over', body: `At this pace you'll spend about ${format(s.projected)} this month, against a ${format(s.limit)} limit. About ${format(s.safePerDay)} a day keeps you on track.` };
  }
}

/** Alerts due now. Each fires at most once a month; the returned state records that it was sent. */
export function dueAlerts(state: AppState, now: Date): { alerts: LimitAlert[]; state: AppState } {
  const month = monthOf(now);
  const budget = overallBudget(state.budgets, month);
  if (!budget || budget.limitPence <= 0) return { alerts: [], state };
  const status = limitStatus(money(budget.limitPence), spentIn(state.expenses, month), month, now);
  const b = { ...budget };
  const alerts: LimitAlert[] = [];
  if (status.fraction >= 1) {
    if (!b.alert100Sent) { alerts.push(alertFor('reached100', status)); b.alert100Sent = true; b.alert80Sent = true; }
  } else if (status.fraction >= RED_AT) {
    // alert80Sent is the stored name for the red (85%) pop-up.
    if (!b.alert80Sent) { alerts.push(alertFor('reached85', status)); b.alert80Sent = true; }
  } else {
    const day = ukDateParts(now).day;
    if (status.onCourseToGoOver && !b.alertPaceSent && day >= PACE_WARNING_DAYS.from && day <= PACE_WARNING_DAYS.to) {
      alerts.push(alertFor('onPace', status)); b.alertPaceSent = true;
    }
  }
  const others = state.budgets.filter((x) => !(x.category === null && x.monthKey === b.monthKey));
  return { alerts, state: { ...state, budgets: [...others, b] } };
}

/**
 * The line shown under the month's spending. Null when all is well.
 * The pace line waits until day 8, as early-month spending is too lumpy to judge.
 */
export function limitWarning(s: LimitStatus, dayOfMonth: number): { tone: 'warn' | 'over'; text: string } | null {
  if (s.isOver) return { tone: 'over', text: `You're ${format(money(-s.left.pence, s.limit.currency))} over your limit this month.` };
  if (s.fraction >= RED_AT) return { tone: 'warn', text: `You've used ${Math.floor(s.fraction * 100)}% of your limit. About ${format(s.safePerDay)} a day keeps you on track.` };
  if (s.onCourseToGoOver && dayOfMonth >= PACE_WARNING_DAYS.from) return { tone: 'warn', text: `At this pace you'll spend about ${format(s.projected)} this month.` };
  return null;
}
