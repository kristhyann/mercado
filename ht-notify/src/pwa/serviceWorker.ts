import { Observable } from '../state/observable';

const UPDATE_CHECK = 60 * 60_000;

class UpdateController extends Observable<boolean> {
  private waiting: ServiceWorker | null = null;

  constructor() {
    super(false);
  }

  async register(): Promise<void> {
    if (!('serviceWorker' in navigator)) return;
    navigator.serviceWorker.addEventListener('message', (event: MessageEvent<unknown>) => {
      const data = event.data as { type?: string; hash?: string } | null;
      if (data?.type === 'OPEN' && data.hash) window.location.hash = data.hash;
    });
    const registration = await navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' });
    this.track(registration);
    registration.addEventListener('updatefound', () => {
      const worker = registration.installing;
      worker?.addEventListener('statechange', () => this.track(registration));
    });
    window.setInterval(() => void registration.update().catch(() => {}), UPDATE_CHECK);
  }

  /** Só troca de versão quando o usuário pede; antes disso a versão atual segue inteira. */
  apply(): void {
    if (!this.waiting) return;
    if (this.waiting.state !== 'installed') {
      // Outra aba já ativou a versão nova; aqui só falta recarregar.
      window.location.reload();
      return;
    }
    navigator.serviceWorker.addEventListener('controllerchange', () => window.location.reload(), { once: true });
    this.waiting.postMessage('SKIP_WAITING');
  }

  private track(registration: ServiceWorkerRegistration): void {
    // Sem controlador é a primeira instalação, não uma atualização.
    if (!registration.waiting || !navigator.serviceWorker.controller) return;
    this.waiting = registration.waiting;
    this.set(true);
  }
}

export const updates = new UpdateController();
