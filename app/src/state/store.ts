import { addDueBills } from '@/domain/checkIn';
import { useSyncExternalStore } from 'react';
import { syncAutoList } from '@/domain/autoList';
import { dueAlerts, LimitAlert } from '@/domain/limit';
import { AppState, emptyState } from '@/domain/types';
import { storage } from './storage';

const KEY = 'expense-app/state/v1';
let state: AppState | null = null;
const listeners = new Set<() => void>();

function load(): AppState {
  if (state) return state;
  try {
    const raw = storage.get(KEY);
    state = raw ? { ...emptyState(), ...JSON.parse(raw) } : emptyState();
    state = syncAutoList(checkLimit(addDueBills(state!, new Date())), new Date());
  } catch {
    state = emptyState();
  }
  return state!;
}

export function getState(): AppState { return load(); }

/** Applies a change, saves it, and redraws screens that use it. */
export function update(change: (s: AppState) => AppState): void {
  // The grocery list keeps itself up to date from receipts after every change.
  state = syncAutoList(checkLimit(addDueBills(change(load()), new Date())), new Date());
  storage.set(KEY, JSON.stringify(state));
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
