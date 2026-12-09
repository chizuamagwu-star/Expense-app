// One-off updates to data people already have. Each runs once, never deletes anything, and never overrides
// a choice the person made (their shop rules and categories always win).
import { ukMerchants } from './merchants';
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

const MIGRATIONS: [string, (s: AppState) => AppState][] = [['2026-12-09-fitness', gymsToFitness]];

export function runMigrations(state: AppState): AppState {
  let s = state;
  for (const [id, run] of MIGRATIONS) {
    if (s.migrations?.includes(id)) continue;
    s = { ...run(s), migrations: [...(s.migrations ?? []), id] };
  }
  return s;
}
