import {
  Bell,
  CircleCheck,
  CircleX,
  History as HistoryIcon,
  House,
  Layers,
  type LucideIcon,
  Settings2,
} from 'lucide-react';
import { type ComponentType, lazy, Suspense, useEffect, useRef } from 'react';
import { updates } from './pwa/serviceWorker';
import { Home } from './screens/Home';
import { useObservable } from './state/observable';
import { useApp } from './ui/context';
import { Button } from './ui/controls';
import { type Route, ROUTES, useRoute } from './ui/router';

const loaders = {
  Platforms: () => import('./screens/Platforms'),
  Notifications: () => import('./screens/Notifications'),
  History: () => import('./screens/History'),
  Settings: () => import('./screens/Settings'),
};
const Platforms = lazy(() => loaders.Platforms().then((module) => ({ default: module.Platforms })));
const Notifications = lazy(() => loaders.Notifications().then((module) => ({ default: module.Notifications })));
const History = lazy(() => loaders.History().then((module) => ({ default: module.History })));
const Settings = lazy(() => loaders.Settings().then((module) => ({ default: module.Settings })));

/**
 * Traz as outras telas logo após a primeira. A troca fica instantânea, e uma aba antiga
 * não depende de arquivos que uma atualização já tenha removido.
 */
export const preloadScreens = (): void => {
  for (const load of Object.values(loaders)) load().catch(() => {});
};

const SCREENS: Record<Route, { label: string; icon: LucideIcon; screen: ComponentType }> = {
  inicio: { label: 'Início', icon: House, screen: Home },
  plataformas: { label: 'Plataformas', icon: Layers, screen: Platforms },
  notificacoes: { label: 'Notificações', icon: Bell, screen: Notifications },
  historico: { label: 'Histórico', icon: HistoryIcon, screen: History },
  configuracoes: { label: 'Configurações', icon: Settings2, screen: Settings },
};

function useTheme() {
  const { theme } = useApp().state.settings;
  useEffect(() => {
    const query = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'auto' && query.matches);
      document.documentElement.dataset['theme'] = dark ? 'dark' : 'light';
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0c1115' : '#edf0f2');
    };
    apply();
    try {
      // Cópia lida por /theme.js antes da primeira pintura.
      localStorage.setItem('ht-theme', theme);
    } catch {
      // Sem localStorage o tema ainda é aplicado, só que depois de carregar.
    }
    query.addEventListener('change', apply);
    return () => query.removeEventListener('change', apply);
  }, [theme]);
}

function Navigation({ current }: { current: Route }) {
  return (
    <nav
      aria-label="Principal"
      className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-surface pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] lg:inset-y-0 lg:right-auto lg:w-60 lg:border-t-0 lg:border-r lg:p-4"
    >
      <p className="hidden items-center gap-3 px-3 pt-3 pb-8 text-lg font-bold tracking-tight lg:flex">
        <img src="/icons/icon.svg" alt="" className="size-9" />
        HT Notify
      </p>
      <ul className="mx-auto flex max-w-lg lg:flex-col lg:gap-1">
        {ROUTES.map((route) => {
          const { label, icon: Icon } = SCREENS[route];
          return (
            <li key={route} className="min-w-0 flex-auto">
              <a
                href={`#/${route}`}
                aria-current={route === current ? 'page' : undefined}
                className="group flex h-14 flex-col items-center justify-center gap-0.5 px-0.5 text-[0.625rem] font-semibold text-muted min-[25rem]:text-[0.6875rem] transition aria-[current]:text-ink lg:h-12 lg:flex-row lg:justify-start lg:gap-3 lg:rounded-xl lg:px-3 lg:text-base lg:hover:bg-sunken lg:aria-[current]:bg-sunken"
              >
                <span className="grid h-6.5 w-12 max-w-full place-items-center rounded-full transition group-aria-[current]:bg-signal group-aria-[current]:text-on-signal lg:w-9">
                  <Icon size={20} aria-hidden />
                </span>
                <span className="max-w-full truncate">{label}</span>
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function Toasts() {
  const { store } = useApp();
  const toasts = useObservable(store.toasts);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const layer = ref.current;
    if (!layer || !('showPopover' in layer)) return;
    // Reabrir coloca os avisos acima de qualquer painel modal aberto depois deles.
    if (layer.matches(':popover-open')) layer.hidePopover();
    if (toasts.length > 0) layer.showPopover();
  }, [toasts]);
  return (
    <div
      ref={ref}
      popover="manual"
      aria-live="polite"
      className="toasts pointer-events-none fixed inset-x-4 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] flex-col items-center gap-2 lg:right-6 lg:bottom-6 lg:left-auto lg:items-end"
    >
      {toasts.map(({ id, text, tone }) => {
        const Icon = tone === 'ok' ? CircleCheck : CircleX;
        return (
          <button
            key={id}
            type="button"
            data-testid="toast"
            onClick={() => store.toasts.dismiss(id)}
            className="rise pointer-events-auto flex max-w-md items-center gap-3 rounded-xl bg-ink px-4 py-3 text-left text-sm font-medium text-bg shadow-lg"
          >
            <Icon size={20} className="shrink-0" aria-hidden />
            {text}
          </button>
        );
      })}
    </div>
  );
}

function UpdateNotice() {
  const ready = useObservable(updates);
  const running = useApp().state.run?.status === 'running';
  if (!ready) return null;
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4">
      <p className="font-medium">
        {running ? 'Há uma nova versão. Pause ou conclua a execução para atualizar.' : 'Há uma nova versão do app.'}
      </p>
      <Button tone="primary" disabled={running} onClick={() => updates.apply()}>
        Atualizar
      </Button>
    </div>
  );
}

export function App() {
  useTheme();
  const route = useRoute();
  const { label, screen: Screen } = SCREENS[route];
  useEffect(() => {
    document.title = route === 'inicio' ? 'HT Notify' : `${label} | HT Notify`;
    window.scrollTo(0, 0);
  }, [route, label]);
  return (
    <>
      <Navigation current={route} />
      <main className="pt-[max(0.75rem,env(safe-area-inset-top))] pr-[max(1rem,env(safe-area-inset-right))] pb-[calc(5rem+env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] lg:ml-60 lg:px-10 lg:py-8">
        <div className="mx-auto max-w-5xl">
          <UpdateNotice />
          <div key={route} className="rise">
            <Suspense fallback={null}>
              <Screen />
            </Suspense>
          </div>
        </div>
      </main>
      <Toasts />
    </>
  );
}
