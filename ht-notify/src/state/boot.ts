import { Bus } from '../data/bus';
import { openDatabase } from '../data/db';
import { Repository } from '../data/repository';
import { createCoordinator } from '../engine/coordinator';
import { Engine } from '../engine/engine';
import { SystemNotifier } from '../engine/notifier';
import { AppStore, ToastStore } from './store';

export async function bootApp(): Promise<AppStore> {
  if (!('indexedDB' in window)) throw new Error('Este navegador não permite salvar dados locais.');
  const db = await openDatabase();
  const bus = new Bus();
  const repository = new Repository(db, bus);
  const notifier = new SystemNotifier();
  const toasts = new ToastStore();
  const [config, run] = await Promise.all([repository.loadConfig(), repository.latestRun()]);
  const engine = new Engine({
    db,
    repository,
    bus,
    notifier,
    coordinator: createCoordinator(),
    onError: (message) => toasts.show(message, 'bad'),
  });
  const store = new AppStore(
    { ...config, run, permission: notifier.permission() },
    repository,
    engine,
    bus,
    toasts,
    notifier,
  );
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') store.refresh();
    else void store.flushProgram();
  });
  // Mudar a permissão nas configurações do site não dispara visibilitychange no computador.
  if ('permissions' in navigator) {
    navigator.permissions
      .query({ name: 'notifications' })
      .then((status) => status.addEventListener('change', store.refresh))
      .catch(() => {});
  }
  window.addEventListener('pageshow', store.refresh);
  window.addEventListener('pagehide', () => void store.flushProgram());
  return store;
}
