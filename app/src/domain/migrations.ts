// One-off updates to data people already have. Each runs once, never deletes anything, and never overrides
// a choice the person made (their shop rules and categories always win).
import { ukMerchants } from './merchants';
import { foldLines } from './receiptLines';
import { AppState } from './types';

/** 2026-12-09: Fitness became a category. Gym purchases filed automatically under Entertainment move to Fitness. */
function gymsToFitness(state: AppState): AppState {
  const ruled = new Set(state.rules.map((r) => r.merchant.toLowerCase()));
  return {
    ...state,
    expenses: state.expenses.map((e) => {
      if (e.category !== 'Entertainment') return e;
      if (e.merchant && ruled.has(e.merchant.toLowerCase())) return e;
      const match = ukMerchants.match(e.merchantRaw || e.merchant || '') ?? (e.merchant ? ukMerchants.match(e.merchant) : null);
      return match?.category === 'Fitness' ? { ...e, category: 'Fitness' } : e;
    }),
  };
}

/**
 * 2026-12-10: discount lines stopped being items. On receipts already saved, each discount joins the item above it
 * (bill-wide ones are shared across items), so the purchase total never changes. Refund purchases are left alone.
 */
function foldDiscounts(state: AppState): AppState {
  return {
    ...state,
    expenses: state.expenses.map((e) => {
      if (e.amountPence <= 0 || !e.items.some((i) => i.pricePence < 0)) return e;
      const { items, adjustments } = foldLines(e.items);
      const tidy = items.map((i) => (i.shelfPence === i.pricePence ? (({ shelfPence: _s, ...rest }) => rest)(i) : i));
      return { ...e, items: tidy, ...(adjustments.length ? { adjustments: [...(e.adjustments ?? []), ...adjustments] } : {}) };
    }),
  };
}

const MIGRATIONS: [string, (s: AppState) => AppState][] = [['2026-12-09-fitness', gymsToFitness], ['2026-12-10-fold-discounts', foldDiscounts]];

export function runMigrations(state: AppState): AppState {
  let s = state;
  for (const [id, run] of MIGRATIONS) {
    if (s.migrations?.includes(id)) continue;
    s = { ...run(s), migrations: [...(s.migrations ?? []), id] };
  }
  return s;
}
