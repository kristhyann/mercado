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

/**
 * Segundos até `target`, ou null. O valor só muda uma vez por segundo, então o React
 * só redesenha quando o número na tela muda; sem alvo ou com a tela oculta, não há relógio.
 */
export function useSecondsUntil(target: number | null): number | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (target === null) return;
    let timer = 0;
    const tick = () => {
      window.clearTimeout(timer);
      if (document.visibilityState === 'hidden') return;
      const current = Date.now();
      setNow(current);
      if (current >= target) return;
      timer = window.setTimeout(tick, ((target - current) % 1000) + 5 || 1000);
    };
    timer = window.setTimeout(tick, 0);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [target]);
  return target === null ? null : Math.max(0, Math.ceil((target - now) / 1000));
}
