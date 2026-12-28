import type { NotificationContent } from '../domain/message';
import type { AlertPrefs } from '../domain/types';

export type PermissionState = NotificationPermission | 'unsupported';

export interface NotificationRequest extends NotificationContent {
  tag: string;
  icon: string | null;
  alerts: AlertPrefs;
  at: number;
}

export interface Notifier {
  permission(): PermissionState;
  requestPermission(): Promise<PermissionState>;
  /** Resolve quando a API aceita a notificação. Não informa entrega nem leitura. */
  show(request: NotificationRequest): Promise<void>;
  /** A notificação ainda está na bandeja? Usado para reconciliar após uma queda. */
  isShown(tag: string): Promise<boolean>;
}

export const notificationsSupported = (): boolean =>
  'serviceWorker' in navigator &&
  'Notification' in globalThis &&
  'ServiceWorkerRegistration' in globalThis &&
  'showNotification' in ServiceWorkerRegistration.prototype;

/** `renotify`, `vibrate` e `timestamp` existem no Chromium, mas não na tipagem do DOM. */
interface ExtendedOptions extends NotificationOptions {
  vibrate?: number[];
  timestamp?: number;
}

export function buildOptions(request: NotificationRequest, icon: string, badge: string): ExtendedOptions {
  const { alerts } = request;
  const silent = alerts.silent || !alerts.sound;
  return {
    body: request.body,
    tag: request.tag,
    icon,
    badge,
    lang: 'pt-BR',
    timestamp: request.at,
    silent,
    // A especificação proíbe combinar `silent: true` com `vibrate`.
    ...(silent ? {} : { vibrate: alerts.vibrate ? [120, 60, 120] : [] }),
    data: { url: '/#/historico' },
  };
}

function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), ms);
    promise.then(resolve, reject).finally(() => clearTimeout(timer));
  });
}

const embedded = new Map<string, Promise<string>>();

/**
 * O sistema busca o ícone fora do cache do Service Worker, então embutimos a imagem
 * como data URL para que ela também apareça offline.
 */
function embed(url: string): Promise<string> {
  let image = embedded.get(url);
  if (!image) {
    image = fetch(url)
      .then((response) => (response.ok ? response.blob() : Promise.reject(new Error(url))))
      .then(
        (blob) =>
          new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result as string);
            reader.onerror = () => reject(new Error(url));
            reader.readAsDataURL(blob);
          }),
      )
      .catch(() => {
        embedded.delete(url);
        return url;
      });
    embedded.set(url, image);
  }
  return image;
}

export class SystemNotifier implements Notifier {
  permission(): PermissionState {
    return notificationsSupported() ? Notification.permission : 'unsupported';
  }

  async requestPermission(): Promise<PermissionState> {
    if (!notificationsSupported()) return 'unsupported';
    return Notification.requestPermission();
  }

  async show(request: NotificationRequest): Promise<void> {
    const registration = await this.registration();
    const [icon, badge] = await Promise.all([
      request.icon ?? embed('/icons/icon-192.png'),
      embed('/icons/badge-96.png'),
    ]);
    await withTimeout(
      registration.showNotification(request.title, buildOptions(request, icon, badge)),
      15_000,
      'O navegador não confirmou a notificação a tempo.',
    );
  }

  async isShown(tag: string): Promise<boolean> {
    const registration = await this.registration();
    return (await registration.getNotifications({ tag })).length > 0;
  }

  private registration(): Promise<ServiceWorkerRegistration> {
    return withTimeout(navigator.serviceWorker.ready, 8_000, 'O Service Worker ainda não está ativo.');
  }
}
