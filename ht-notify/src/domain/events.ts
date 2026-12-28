import type { EventId, Kind, KindMode, Program } from './types';

interface EventInfo {
  label: string;
  /** Eventos que só fazem sentido para um tipo de recebimento. */
  only?: Kind;
}

export const EVENTS: Record<EventId, EventInfo> = {
  pix_issued: { label: 'Pix emitido' },
  pix_approved: { label: 'Pix aprovado' },
  card_approved: { label: 'Cartão aprovado' },
  boleto_issued: { label: 'Boleto emitido' },
  boleto_approved: { label: 'Boleto aprovado' },
  sale_approved: { label: 'Venda aprovada', only: 'sale' },
  commission_approved: { label: 'Comissão aprovada', only: 'commission' },
  custom: { label: 'Mensagem personalizada' },
};

export const EVENT_IDS = Object.keys(EVENTS) as EventId[];

export const KIND_LABEL: Record<Kind, string> = { sale: 'Venda', commission: 'Comissão' };

export const KIND_MODE_LABEL: Record<KindMode, string> = {
  sale: 'Apenas venda',
  commission: 'Apenas comissão',
  alternate: 'Alternado',
  random: 'Aleatório',
};

export const kindsOf = (mode: KindMode): Kind[] =>
  mode === 'sale' || mode === 'commission' ? [mode] : ['sale', 'commission'];

export const eventsFor = (events: readonly EventId[], kind: Kind): EventId[] =>
  events.filter((id) => (EVENTS[id].only ?? kind) === kind);

export const eventsForMode = (mode: KindMode): EventId[] =>
  EVENT_IDS.filter((id) => {
    const { only } = EVENTS[id];
    return !only || kindsOf(mode).includes(only);
  });

/** Troca o tipo descartando só os eventos que deixaram de fazer sentido. */
export function withKindMode(program: Program, kindMode: KindMode): Pick<Program, 'kindMode' | 'events'> {
  const allowed = eventsForMode(kindMode);
  const events = program.events.filter((id) => allowed.includes(id));
  return { kindMode, events: events.length > 0 ? events : ['pix_approved'] };
}
