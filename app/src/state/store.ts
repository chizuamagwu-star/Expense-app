import { addDueBills } from '@/domain/checkIn';
import { useSyncExternalStore } from 'react';
import { syncAutoList } from '@/domain/autoList';
import { dueAlerts, LimitAlert } from '@/domain/limit';
import { openingView, placeNew } from '@/domain/work';
import { runMigrations } from '@/domain/migrations';
import { AppState, emptyState, restoreState } from '@/domain/types';
import { storage } from './storage';

const KEY = 'expense-app/state/v1';
let state: AppState | null = null;
const listeners = new Set<() => void>();

function load(): AppState {
  if (state) return state;
  try {
    const raw = storage.get(KEY);
    state = runMigrations(restoreState(raw));
    state = syncAutoList(checkLimit(addDueBills(state!, new Date())), new Date());
    state = { ...state, view: openingView(state, new Date()) };
  } catch {
    // Never overwrite saved data we couldn't read: keep a copy before starting fresh.
    try { const raw = storage.get(KEY); if (raw) storage.set(`${KEY}/unreadable-${Date.now()}`, raw); } catch { /* nothing to keep */ }
    state = emptyState();
  }
  return state!;
}

export function getState(): AppState { return load(); }

/** Applies a change, saves it, and redraws screens that use it. */
export function update(change: (s: AppState) => AppState): void {
  // The grocery list keeps itself up to date from receipts after every change.
  const before = load();
  // New spending goes to the side you're on (Personal or Work).
  state = syncAutoList(checkLimit(addDueBills(placeNew(before, change(before), new Date()), new Date())), new Date());
  storage.set(KEY, JSON.stringify(state));
  listeners.forEach((l) => l());
}

/** Replaces everything saved on this device (used only when moving the website to its new address). */
export function replaceSaved(raw: string): void {
  const old = storage.get(KEY);
  if (old) storage.set(`${KEY}/before-move-${Date.now()}`, old);
  storage.set(KEY, raw);
  state = null;
  load();
  listeners.forEach((l) => l());
}

export function useAppState(): AppState {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, load, load);
}

// Limit pop-up: shown in the app at most once a month for each step. Nothing is sent to the phone.
let popup: LimitAlert | null = null;
function checkLimit(s: AppState): AppState {
  const { alerts, state: next } = dueAlerts(s, new Date());
  if (alerts.length) popup = alerts[alerts.length - 1];
  return next;
}
export function dismissPopup(): void { popup = null; listeners.forEach((l) => l()); }
export function useLimitPopup(): LimitAlert | null {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, () => popup, () => popup);
}
