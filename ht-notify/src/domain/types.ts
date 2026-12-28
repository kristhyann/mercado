export type Kind = 'sale' | 'commission';
export type KindMode = Kind | 'alternate' | 'random';

export type EventId =
  | 'pix_issued'
  | 'pix_approved'
  | 'card_approved'
  | 'boleto_issued'
  | 'boleto_approved'
  | 'sale_approved'
  | 'commission_approved'
  | 'custom';

export type Pick = 'sequence' | 'random';

export interface Platform {
  id: string;
  name: string;
  /** Data URL da imagem já recortada e comprimida, ou null para usar o ícone do app. */
  icon: string | null;
  color: string;
  defaultTitle: string;
  defaultMessage: string;
  defaultKind: Kind;
  defaultValueCents: number;
  createdAt: number;
  updatedAt: number;
}

export type ValueConfig =
  | { mode: 'fixed'; cents: number }
  | { mode: 'random'; minCents: number; maxCents: number }
  | { mode: 'list'; cents: number[]; pick: Pick };

export type IntervalConfig =
  | { mode: 'manual' }
  | { mode: 'fixed'; ms: number }
  | { mode: 'random'; minMs: number; maxMs: number };

/** Quando sai o primeiro disparo automático: no início ou depois de um intervalo. */
export type FirstShot = 'immediate' | 'delayed';

export interface OrderCodeConfig {
  prefix: string;
  length: number;
}

export interface AlertPrefs {
  sound: boolean;
  vibrate: boolean;
  silent: boolean;
}

/** O que o usuário edita na tela Notificações. */
export interface Program {
  platformId: string;
  kindMode: KindMode;
  events: EventId[];
  eventPick: Pick;
  customMessage: string;
  value: ValueConfig;
  quantity: number;
  interval: IntervalConfig;
  firstShot: FirstShot;
  startAt: number | null;
  order: OrderCodeConfig;
}

/** Cópia imutável usada por uma execução. */
export interface RunConfig extends Program {
  platform: Platform;
  alerts: AlertPrefs;
}

export type RunStatus =
  | 'waiting'
  | 'running'
  | 'paused'
  | 'completed'
  | 'cancelled'
  | 'interrupted'
  | 'error';

export interface Run {
  id: string;
  config: RunConfig;
  status: RunStatus;
  createdAt: number;
  startedAt: number | null;
  endedAt: number | null;
  /** Disparos já reservados. É o contador que garante a quantidade exata. */
  attempted: number;
  succeeded: number;
  failed: number;
  consecutiveFailures: number;
  /** Soma dos valores cujos disparos foram aceitos pela API. */
  valueCents: number;
  nextAt: number | null;
  remainingMs: number | null;
  reason: string | null;
}

/**
 * "sent" = a API aceitou a chamada. Não significa entregue, visto nem lido.
 */
export type DispatchStatus = 'pending' | 'sent' | 'failed';

export interface HistoryRecord {
  id: string;
  runId: string | null;
  seq: number;
  platformId: string;
  platformName: string;
  platformColor: string;
  kind: Kind;
  event: EventId;
  valueCents: number;
  orderCode: string;
  title: string;
  message: string;
  at: number;
  status: DispatchStatus;
  reason: string | null;
}

export type Theme = 'light' | 'dark' | 'auto';

export interface Settings {
  theme: Theme;
  activePlatformId: string;
  alerts: AlertPrefs;
  /** Intervalo sugerido ao abrir uma nova programação. */
  defaultInterval: IntervalConfig;
  historyLimit: number;
}
