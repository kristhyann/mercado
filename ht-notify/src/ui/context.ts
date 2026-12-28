import { createContext, useContext, useEffect, useState, useSyncExternalStore } from 'react';
import type { AppState, AppStore } from '../state/store';

export const AppContext = createContext<AppStore | null>(null);

export function useApp(): { store: AppStore; state: AppState } {
  const store = useContext(AppContext);
  if (!store) throw new Error('AppContext ausente');
  const state = useSyncExternalStore(store.subscribe, store.get);
  return { store, state };
}

/** Relógio que só atualiza o componente que o usa. */
export function useNow(intervalMs: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(timer);
  }, [intervalMs]);
  return now;
}
