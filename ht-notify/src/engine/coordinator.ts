/** Elege uma aba para cuidar da execução e avisa as demais que já existe uma. */
export interface Coordinator {
  /**
   * `fresh` é true quando a liderança foi obtida logo ao abrir (ninguém executava)
   * e false quando foi herdada de outra aba que fechou.
   * `onFollower` avisa que outra aba já está na liderança.
   */
  acquire(onLeader: (fresh: boolean) => void, onFollower: () => void): () => void;
}

const LOCK = 'ht-notify-engine';
/** Ao recarregar, a página antiga pode demorar um instante para soltar o bloqueio. */
const BOOT_WINDOW = 3_000;

export class WebLockCoordinator implements Coordinator {
  acquire(onLeader: (fresh: boolean) => void, onFollower: () => void): () => void {
    const abort = new AbortController();
    const requestedAt = Date.now();
    let release = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    // Só depois da janela de abertura dá para afirmar que o bloqueio é de outra aba viva.
    const waiting = window.setTimeout(onFollower, BOOT_WINDOW);
    navigator.locks
      .request(LOCK, { signal: abort.signal }, () => {
        window.clearTimeout(waiting);
        onLeader(Date.now() - requestedAt < BOOT_WINDOW);
        return held;
      })
      .catch((error: unknown) => {
        if (!abort.signal.aborted) console.error('Falha na coordenação entre abas', error);
      });
    return () => {
      window.clearTimeout(waiting);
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
