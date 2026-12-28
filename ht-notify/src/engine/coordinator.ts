/** Elege uma única aba para controlar os temporizadores. */
export interface Coordinator {
  /**
   * `fresh` é true quando a liderança foi obtida logo ao abrir (ninguém executava)
   * e false quando foi herdada de outra aba que fechou.
   */
  acquire(onLeader: (fresh: boolean) => void): () => void;
}

const LOCK = 'ht-notify-engine';
/** Ao recarregar, a página antiga pode demorar um instante para soltar o bloqueio. */
const BOOT_WINDOW = 3_000;

export class WebLockCoordinator implements Coordinator {
  acquire(onLeader: (fresh: boolean) => void): () => void {
    const abort = new AbortController();
    const requestedAt = Date.now();
    let release = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    navigator.locks
      .request(LOCK, { signal: abort.signal }, () => {
        onLeader(Date.now() - requestedAt < BOOT_WINDOW);
        return held;
      })
      .catch((error: unknown) => {
        if (!abort.signal.aborted) console.error('Falha na coordenação entre abas', error);
      });
    return () => {
      abort.abort();
      release();
    };
  }
}

/**
 * Sem Web Locks, toda aba age como líder. Continua seguro: a reserva transacional no
 * IndexedDB impede que duas abas emitam o mesmo disparo.
 */
export class SoloCoordinator implements Coordinator {
  acquire(onLeader: (fresh: boolean) => void): () => void {
    onLeader(true);
    return () => {};
  }
}

export const createCoordinator = (): Coordinator =>
  'locks' in navigator ? new WebLockCoordinator() : new SoloCoordinator();
