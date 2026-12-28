import { EVENTS, KIND_LABEL } from './events';
import { formatCents } from './money';
import type { EventId, Kind, Platform } from './types';

/** Marca curta: uma venda simulada não pode ser confundida com uma real. */
export const DEMO_LINE = ' · Demo';
export const DEFAULT_MESSAGE = '{evento}! {tipo}: {valor} | Pedido: {pedido}';
export const DEFAULT_CUSTOM_MESSAGE = 'Nova {tipo} registrada: {valor} | Pedido: {pedido}';

export const VARIABLES = ['{evento}', '{tipo}', '{valor}', '{pedido}', '{plataforma}'] as const;

export interface MessageInput {
  platform: Platform;
  event: EventId;
  kind: Kind;
  valueCents: number;
  orderCode: string;
  customMessage: string;
}

export interface NotificationContent {
  title: string;
  body: string;
}

/** Fonte única do texto: a prévia e a notificação do sistema passam por aqui. */
export function renderMessage(input: MessageInput): NotificationContent {
  const { platform, event, kind } = input;
  const values = new Map([
    ['evento', event === 'custom' ? 'Atualização' : EVENTS[event].label],
    ['tipo', KIND_LABEL[kind]],
    ['valor', formatCents(input.valueCents)],
    ['pedido', input.orderCode],
    ['plataforma', platform.name],
  ]);
  const fill = (template: string) =>
    template.replace(/\{(\w+)\}/g, (match, key: string) => values.get(key) ?? match);

  const template = event === 'custom' ? input.customMessage : platform.defaultMessage;
  const text = fill(template || DEFAULT_MESSAGE);
  return {
    title: fill(platform.defaultTitle || platform.name),
    // O código do pedido começa com DEMO e já identifica a simulação; sem ele, entra a marca curta.
    body: text.includes(input.orderCode) ? text : text + DEMO_LINE,
  };
}
