/// <reference lib="webworker" />
declare const self: ServiceWorkerGlobalScope;

// Os dois marcadores são preenchidos no build (veja vite.config.ts).
const FILES = JSON.parse('__PRECACHE__') as string[];
const PREFIX = 'ht-notify-';
const CACHE = `${PREFIX}__SW_VERSION__`;

self.addEventListener('install', (event) => {
  // `reload` ignora o cache HTTP, para nunca misturar arquivos de duas versões.
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(FILES.map((url) => new Request(url, { cache: 'reload' })))),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) {
        if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key);
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') void self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || FILES.length === 0) return;
  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      // Sem `ignoreVary`, um "Vary: Origin" do servidor faria módulos e fontes falharem offline.
      const cached = await cache.match(request.mode === 'navigate' ? '/' : request, {
        ignoreSearch: true,
        ignoreVary: true,
      });
      return cached ?? fetch(request);
    })(),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const data = event.notification.data as { url?: string } | null;
  const target = new URL(data?.url ?? '/', self.location.origin);
  if (target.origin !== self.location.origin) return;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const open = windows[0];
      if (!open) {
        await self.clients.openWindow(target.href);
        return;
      }
      // Não navega: recarregar a aba interromperia uma execução em andamento.
      open.postMessage({ type: 'OPEN', hash: target.hash });
      await open.focus();
    })(),
  );
});
