import { eventsFor } from '../domain/events';
import { type NotificationContent, renderMessage } from '../domain/message';
import { generateOrderCode } from '../domain/orderCode';
import { pickEvent, pickKind, pickValue } from '../domain/planner';
import type { Platform, Program } from '../domain/types';

/** Prévia determinística do primeiro disparo; o código real é sorteado na hora do envio. */
export function previewOf(program: Program, platform: Platform): NotificationContent {
  const first = () => 0;
  let step = 11;
  const kind = pickKind(program, 0, first);
  const possible = eventsFor(program.events, kind).length > 0;
  const hasValue = program.value.mode !== 'list' || program.value.cents.length > 0;
  const length = Number.isFinite(program.order.length) ? Math.min(12, Math.max(0, program.order.length)) : 7;
  return renderMessage({
    platform,
    kind,
    event: possible ? pickEvent(program, kind, 0, first) : 'pix_approved',
    valueCents: hasValue ? pickValue(program.value, 0, first) : 0,
    orderCode: generateOrderCode({ ...program.order, length }, Date.now(), (max) => (step = (step * 7 + 5) % max)),
    customMessage: program.customMessage,
  });
}
