/**
 * Leitura defensiva de dados que vieram do IndexedDB ou de um backup.
 * Cada função devolve um objeto válido ou null; nada é aceito "por confiança".
 */
import { EVENTS } from './events';
import { LIMITS } from './limits';
import { isValidCents } from './money';
import { cleanPrefix } from './orderCode';
import { cleanText } from './text';
import type {
  AlertPrefs,
  EventId,
  FirstShot,
  HistoryRecord,
  IntervalConfig,
  Kind,
  KindMode,
  Pick,
  Platform,
  Program,
  Run,
  RunStatus,
  Settings,
  Theme,
  ValueConfig,
} from './types';
import { validateInterval, validateValue } from './validation';

type Dict = Record<string, unknown>;

const isDict = (value: unknown): value is Dict =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const oneOf = <T extends string>(value: unknown, options: readonly T[]): T | null =>
  options.find((option) => option === value) ?? null;
const isTime = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 8.64e15;
const isCount = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0;
const isId = (value: unknown): value is string => typeof value === 'string' && /^[\w:-]{1,64}$/.test(value);
const isColor = (value: unknown): value is string =>
  typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);
const timeOrNull = (value: unknown): number | null => (isTime(value) ? value : null);
const textOrNull = (value: unknown): string | null =>
  typeof value === 'string' ? cleanText(value, 300) : null;

const KINDS: readonly Kind[] = ['sale', 'commission'];
const KIND_MODES: readonly KindMode[] = ['sale', 'commission', 'alternate', 'random'];
const PICKS: readonly Pick[] = ['sequence', 'random'];
const STATUSES: readonly RunStatus[] = [
  'waiting',
  'running',
  'paused',
  'completed',
  'cancelled',
  'interrupted',
  'error',
];

const isEvent = (value: unknown): value is EventId => typeof value === 'string' && Object.hasOwn(EVENTS, value);

/** Só imagens rasterizadas embutidas: SVG e URLs externas ficam de fora. */
export const isIconData = (value: unknown): value is string =>
  typeof value === 'string' &&
  value.length <= LIMITS.iconBytes * 1.4 &&
  /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value);

export function parsePlatform(raw: unknown): Platform | null {
  if (!isDict(raw) || !isId(raw['id']) || typeof raw['name'] !== 'string') return null;
  const name = cleanText(raw['name'], LIMITS.platformName);
  if (!name) return null;
  const text = (key: string, max: number) => (typeof raw[key] === 'string' ? cleanText(raw[key], max) : '');
  const createdAt = isTime(raw['createdAt']) ? raw['createdAt'] : 0;
  return {
    id: raw['id'],
    name,
    icon: isIconData(raw['icon']) ? raw['icon'] : null,
    color: isColor(raw['color']) ? raw['color'].toLowerCase() : '#1f7a5c',
    defaultTitle: text('defaultTitle', LIMITS.title),
    defaultMessage: text('defaultMessage', LIMITS.message),
    defaultKind: oneOf(raw['defaultKind'], KINDS) ?? 'sale',
    defaultValueCents: isValidCents(raw['defaultValueCents']) ? raw['defaultValueCents'] : 1990,
    createdAt,
    updatedAt: isTime(raw['updatedAt']) ? raw['updatedAt'] : createdAt,
  };
}

function parseValue(raw: unknown): ValueConfig | null {
  if (!isDict(raw)) return null;
  let value: ValueConfig | null = null;
  if (raw['mode'] === 'fixed') value = { mode: 'fixed', cents: raw['cents'] as number };
  else if (raw['mode'] === 'random') {
    value = { mode: 'random', minCents: raw['minCents'] as number, maxCents: raw['maxCents'] as number };
  } else if (raw['mode'] === 'list' && Array.isArray(raw['cents'])) {
    value = { mode: 'list', cents: raw['cents'] as number[], pick: oneOf(raw['pick'], PICKS) ?? 'sequence' };
  }
  return value && validateValue(value) === null ? value : null;
}

function parseInterval(raw: unknown): IntervalConfig | null {
  if (!isDict(raw)) return null;
  let interval: IntervalConfig | null = null;
  if (raw['mode'] === 'manual') interval = { mode: 'manual' };
  else if (raw['mode'] === 'fixed') interval = { mode: 'fixed', ms: raw['ms'] as number };
  else if (raw['mode'] === 'random') {
    interval = { mode: 'random', minMs: raw['minMs'] as number, maxMs: raw['maxMs'] as number };
  }
  return interval && validateInterval(interval) === null ? interval : null;
}

function parseAlerts(raw: unknown): AlertPrefs {
  const flag = (key: string, fallback: boolean) =>
    isDict(raw) && typeof raw[key] === 'boolean' ? raw[key] : fallback;
  return { sound: flag('sound', true), vibrate: flag('vibrate', true), silent: flag('silent', false) };
}

export function parseProgram(raw: unknown): Program | null {
  if (!isDict(raw) || !isId(raw['platformId']) || !Array.isArray(raw['events'])) return null;
  const kindMode = oneOf(raw['kindMode'], KIND_MODES);
  const value = parseValue(raw['value']);
  const interval = parseInterval(raw['interval']);
  const quantity = raw['quantity'];
  if (!kindMode || !value || !interval) return null;
  if (!isCount(quantity) || quantity < LIMITS.quantity.min || quantity > LIMITS.quantity.max) return null;
  const order = isDict(raw['order']) ? raw['order'] : {};
  const length = order['length'];
  return {
    platformId: raw['platformId'],
    kindMode,
    events: [...new Set(raw['events'].filter(isEvent))],
    eventPick: oneOf(raw['eventPick'], PICKS) ?? 'sequence',
    customMessage:
      typeof raw['customMessage'] === 'string' ? cleanText(raw['customMessage'], LIMITS.message) : '',
    value,
    quantity,
    interval,
    // Ausente em dados salvos por versões anteriores.
    firstShot: oneOf<FirstShot>(raw['firstShot'], ['immediate', 'delayed']) ?? 'immediate',
    startAt: timeOrNull(raw['startAt']),
    order: {
      prefix: typeof order['prefix'] === 'string' ? cleanPrefix(order['prefix']) : '',
      length:
        isCount(length) && length >= LIMITS.orderLength.min && length <= LIMITS.orderLength.max ? length : 7,
    },
  };
}

export function parseSettings(raw: unknown): Settings | null {
  if (!isDict(raw) || !isId(raw['activePlatformId'])) return null;
  return {
    theme: oneOf<Theme>(raw['theme'], ['light', 'dark', 'auto']) ?? 'auto',
    activePlatformId: raw['activePlatformId'],
    alerts: parseAlerts(raw['alerts']),
    defaultInterval: parseInterval(raw['defaultInterval']) ?? { mode: 'fixed', ms: 30_000 },
    historyLimit: LIMITS.history.includes(raw['historyLimit'] as number) ? (raw['historyLimit'] as number) : 1000,
  };
}

export function parseRun(raw: unknown): Run | null {
  if (!isDict(raw) || !isId(raw['id']) || !isDict(raw['config']) || !isTime(raw['createdAt'])) return null;
  const program = parseProgram(raw['config']);
  const platform = parsePlatform(raw['config']['platform']);
  const status = oneOf(raw['status'], STATUSES);
  const { attempted, succeeded, failed, consecutiveFailures, valueCents } = raw;
  if (!program || !platform || !status) return null;
  if (!isCount(attempted) || !isCount(succeeded) || !isCount(failed) || !isCount(valueCents)) return null;
  if (attempted > program.quantity || succeeded + failed > attempted) return null;
  return {
    id: raw['id'],
    config: { ...program, platform, alerts: parseAlerts(raw['config']['alerts']) },
    status,
    createdAt: raw['createdAt'],
    startedAt: timeOrNull(raw['startedAt']),
    endedAt: timeOrNull(raw['endedAt']),
    attempted,
    succeeded,
    failed,
    consecutiveFailures: isCount(consecutiveFailures) ? consecutiveFailures : 0,
    valueCents,
    nextAt: timeOrNull(raw['nextAt']),
    remainingMs: timeOrNull(raw['remainingMs']),
    reason: textOrNull(raw['reason']),
  };
}

export function parseHistory(raw: unknown): HistoryRecord | null {
  if (!isDict(raw) || !isId(raw['id']) || !isTime(raw['at']) || !isValidCents(raw['valueCents'])) return null;
  const kind = oneOf(raw['kind'], KINDS);
  const status = oneOf(raw['status'], ['pending', 'sent', 'failed'] as const);
  const { platformId, platformName, orderCode, title, message, event, seq, runId } = raw;
  if (!kind || !status || !isId(platformId) || !isEvent(event)) return null;
  if (typeof platformName !== 'string' || typeof orderCode !== 'string') return null;
  if (typeof title !== 'string' || typeof message !== 'string') return null;
  return {
    id: raw['id'],
    runId: isId(runId) ? runId : null,
    seq: isCount(seq) ? seq : 0,
    platformId,
    platformName,
    platformColor: isColor(raw['platformColor']) ? raw['platformColor'] : '#1f7a5c',
    kind,
    event,
    valueCents: raw['valueCents'],
    orderCode,
    title,
    message,
    at: raw['at'],
    status,
    reason: textOrNull(raw['reason']),
  };
}
