import { createContext, useCallback, useContext, useEffect, useState, useSyncExternalStore } from 'react';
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
 * Segundos até `target`, ou null. O React só redesenha quando o número na tela muda; sem alvo
 * ou com a tela oculta, não há relógio.
 */
export function useSecondsUntil(target: number | null): number | null {
  const subscribe = useCallback(
    (update: () => void) => {
      if (target === null) return () => {};
      let timer = 0;
      const tick = () => {
        window.clearTimeout(timer);
        if (document.visibilityState === 'hidden') return;
        update();
        const left = target - Date.now();
        if (left > 0) timer = window.setTimeout(tick, (left % 1000) + 5);
      };
      tick();
      document.addEventListener('visibilitychange', tick);
      return () => {
        window.clearTimeout(timer);
        document.removeEventListener('visibilitychange', tick);
      };
    },
    [target],
  );
  // Lido na hora de desenhar: nunca aparece por um instante a contagem do alvo anterior.
  return useSyncExternalStore(subscribe, () =>
    target === null ? null : Math.max(0, Math.ceil((target - Date.now()) / 1000)),
  );
}
