import { useSyncExternalStore } from 'react';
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
  } catch {
    state = emptyState();
  }
  return state!;
}

export function getState(): AppState { return load(); }

/** Applies a change, saves it, and redraws screens that use it. */
export function update(change: (s: AppState) => AppState): void {
  state = change(load());
  storage.set(KEY, JSON.stringify(state));
  listeners.forEach((l) => l());
}

export function useAppState(): AppState {
  return useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l); }, load, load);
}
