// Moving the website to an address without anyone's name in it. Data lives in each browser, tied to the address,
// so the old address hands it straight to the new one (never through a server).
import { AppState, restoreState } from './types';

export const NEW_HOME = 'https://studentspend.expo.app';
/** The old address, and its preview addresses (name--id.expo.app). */
export const isOldHost = (host: string) => /^chizuamagwu-expense-app(--[a-z0-9-]+)?\.expo\.app$/i.test(host);
export const isOldOrigin = (origin: string) => { try { const u = new URL(origin); return u.protocol === 'https:' && isOldHost(u.host); } catch { return false; } };

export type MovePackage = { kind: 'expense-app-move' | 'expense-app-backup'; version: 1; state: string; photos: Record<string, string[]>; at: string };

/** What a backup file holds, to show before restoring it. */
export function backupSummary(s: AppState) {
  return { purchases: s.expenses.length, claims: s.trips.length + Object.keys(s.claims ?? {}).filter((k) => k.startsWith('month:')).length, approvals: s.approvalsHandled?.length ?? 0 };
}

/** A name for the backup file: "Expense app backup 2026-12-16.json". */
export const backupFileName = (now: Date) => `Expense app backup ${now.toISOString().slice(0, 10)}.json`;

export const hasSpending = (s: AppState) => s.expenses.length > 0 || s.groceries.length > 0 || s.trips.length > 0 || s.bills.length > 0;

/** Checks a package from the old address and gets its saved data ready for the new one. */
export function readMove(p: unknown): { raw: string; photos: Record<string, string[]>; state: AppState } | null {
  const m = p as Partial<MovePackage> | null;
  if (!m || (m.kind !== 'expense-app-move' && m.kind !== 'expense-app-backup') || typeof m.state !== 'string') return null;
  try {
    // Reminders are tied to the old address, so they start off here and you turn them on again.
    const state = { ...restoreState(m.state), reminderOn: false };
    const photos = m.photos && typeof m.photos === 'object' ? m.photos : {};
    return { raw: JSON.stringify(state), photos, state };
  } catch { return null; }
}
