import { useSyncExternalStore } from 'react';

export const ROUTES = ['inicio', 'plataformas', 'notificacoes', 'historico', 'configuracoes'] as const;
export type Route = (typeof ROUTES)[number];

const read = (): Route => {
  const name = window.location.hash.replace(/^#\/?/, '');
  return ROUTES.find((route) => route === name) ?? 'inicio';
};

const subscribe = (listener: () => void) => {
  window.addEventListener('hashchange', listener);
  return () => window.removeEventListener('hashchange', listener);
};

export const useRoute = (): Route => useSyncExternalStore(subscribe, read);
export const go = (route: Route): void => {
  window.location.hash = `/${route}`;
};
