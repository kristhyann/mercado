import { eventsFor } from './events';
import { randomBetween, type RandomInt } from './random';
import type { EventId, FirstShot, IntervalConfig, Kind, Program, Run, ValueConfig } from './types';

export function pickKind(program: Program, seq: number, random: RandomInt): Kind {
  switch (program.kindMode) {
    case 'alternate':
      return seq % 2 === 0 ? 'sale' : 'commission';
    case 'random':
      return random(2) === 0 ? 'sale' : 'commission';
    default:
      return program.kindMode;
  }
}

export function pickEvent(program: Program, kind: Kind, seq: number, random: RandomInt): EventId {
  const options = eventsFor(program.events, kind);
  // No modo alternado cada tipo aparece a cada dois disparos; sem isto metade dos eventos seria pulada.
  const turn = program.kindMode === 'alternate' ? Math.floor(seq / 2) : seq;
  const index = program.eventPick === 'random' ? random(options.length) : turn % options.length;
  const event = options[index];
  if (!event) throw new Error('Nenhum evento compatível com o tipo selecionado');
  return event;
}

export function pickValue(value: ValueConfig, seq: number, random: RandomInt): number {
  switch (value.mode) {
    case 'fixed':
      return value.cents;
    case 'random':
      return randomBetween(value.minCents, value.maxCents, random);
    case 'list': {
      const index = value.pick === 'random' ? random(value.cents.length) : seq % value.cents.length;
      const cents = value.cents[index];
      if (cents === undefined) throw new Error('Lista de valores vazia');
      return cents;
    }
  }
}

export function pickInterval(interval: IntervalConfig, random: RandomInt): number | null {
  switch (interval.mode) {
    case 'manual':
      return null;
    case 'fixed':
      return interval.ms;
    case 'random':
      return randomBetween(interval.minMs, interval.maxMs, random);
  }
}

export const maxInterval = (interval: IntervalConfig): number =>
  interval.mode === 'manual' ? 0 : interval.mode === 'fixed' ? interval.ms : interval.maxMs;

export interface Range {
  min: number;
  max: number;
}

export function projectedTotal(value: ValueConfig, quantity: number): Range {
  if (value.mode === 'fixed') return { min: value.cents * quantity, max: value.cents * quantity };
  if (value.mode === 'random') {
    return { min: value.minCents * quantity, max: value.maxCents * quantity };
  }
  if (value.cents.length === 0) return { min: 0, max: 0 };
  if (value.pick === 'random') {
    return { min: Math.min(...value.cents) * quantity, max: Math.max(...value.cents) * quantity };
  }
  let total = 0;
  for (let seq = 0; seq < quantity; seq++) total += value.cents[seq % value.cents.length] ?? 0;
  return { min: total, max: total };
}

/** Espera entre o início e o primeiro disparo. */
export const firstDelay = (interval: IntervalConfig, firstShot: FirstShot, random: RandomInt): number =>
  firstShot === 'delayed' ? (pickInterval(interval, random) ?? 0) : 0;

/** Do início ao último disparo; null quando é manual. */
export function projectedDuration(
  interval: IntervalConfig,
  quantity: number,
  firstShot: FirstShot,
): Range | null {
  if (interval.mode === 'manual') return null;
  return gapsDuration(interval, firstShot === 'delayed' ? quantity : quantity - 1);
}

function gapsDuration(interval: Exclude<IntervalConfig, { mode: 'manual' }>, gaps: number): Range {
  return interval.mode === 'fixed'
    ? { min: interval.ms * gaps, max: interval.ms * gaps }
    : { min: interval.minMs * gaps, max: interval.maxMs * gaps };
}

/** Horário do último disparo de uma execução em andamento, se nada a suspender. */
export function projectedEnd(run: Run): Range | null {
  const { interval, quantity } = run.config;
  if (run.status !== 'running' || run.nextAt === null || interval.mode === 'manual') return null;
  const left = gapsDuration(interval, quantity - run.attempted - 1);
  return { min: run.nextAt + left.min, max: run.nextAt + left.max };
}
