import { DEFAULT_CUSTOM_MESSAGE, DEFAULT_MESSAGE } from './message';
import type { Platform, Program, Settings } from './types';

export const DEFAULT_COLOR = '#1f7a5c';

export const newPlatform = (id: string, now: number): Platform => ({
  id,
  name: 'Minha Plataforma',
  icon: null,
  color: DEFAULT_COLOR,
  defaultTitle: '',
  defaultMessage: DEFAULT_MESSAGE,
  defaultKind: 'sale',
  defaultValueCents: 1990,
  createdAt: now,
  updatedAt: now,
});

export const defaultSettings = (activePlatformId: string): Settings => ({
  theme: 'auto',
  activePlatformId,
  alerts: { sound: true, vibrate: true, silent: false },
  defaultInterval: { mode: 'fixed', ms: 30_000 },
  historyLimit: 1000,
});

export const newProgram = (platform: Platform, settings: Settings): Program => ({
  platformId: platform.id,
  kindMode: platform.defaultKind,
  events: ['pix_approved'],
  eventPick: 'sequence',
  customMessage: DEFAULT_CUSTOM_MESSAGE,
  value: { mode: 'fixed', cents: platform.defaultValueCents },
  quantity: 10,
  interval: settings.defaultInterval,
  firstShot: 'immediate',
  startAt: null,
  order: { prefix: '', length: 7 },
});
