import { eventsFor, KIND_LABEL, kindsOf } from './events';
import { LIMITS } from './limits';
import { formatCents, isValidCents } from './money';
import type { IntervalConfig, Program, ValueConfig } from './types';

export type ProgramField = 'events' | 'customMessage' | 'value' | 'quantity' | 'interval' | 'startAt' | 'order';
export type ProgramErrors = Partial<Record<ProgramField, string>>;

const between = (value: number, range: { min: number; max: number }) =>
  Number.isSafeInteger(value) && value >= range.min && value <= range.max;

export function validateValue(value: ValueConfig): string | null {
  const limits = `Use valores entre ${formatCents(LIMITS.cents.min)} e ${formatCents(LIMITS.cents.max)}.`;
  switch (value.mode) {
    case 'fixed':
      return isValidCents(value.cents) ? null : limits;
    case 'random':
      if (!isValidCents(value.minCents) || !isValidCents(value.maxCents)) return limits;
      return value.minCents < value.maxCents ? null : 'O valor mínimo precisa ser menor que o máximo.';
    case 'list':
      if (value.cents.length === 0) return 'Adicione pelo menos um valor à lista.';
      if (value.cents.length > LIMITS.valueList) return `A lista aceita até ${LIMITS.valueList} valores.`;
      return value.cents.every(isValidCents) ? null : limits;
  }
}

export function validateInterval(interval: IntervalConfig): string | null {
  const limits = 'Use intervalos entre 5 segundos e 24 horas.';
  switch (interval.mode) {
    case 'manual':
      return null;
    case 'fixed':
      return between(interval.ms, LIMITS.interval) ? null : limits;
    case 'random':
      if (!between(interval.minMs, LIMITS.interval) || !between(interval.maxMs, LIMITS.interval)) return limits;
      return interval.minMs < interval.maxMs ? null : 'O intervalo mínimo precisa ser menor que o máximo.';
  }
}

export function validateProgram(program: Program, now: number): ProgramErrors {
  const errors: ProgramErrors = {};
  const missing = kindsOf(program.kindMode).find((kind) => eventsFor(program.events, kind).length === 0);
  if (missing) {
    errors.events = `Selecione um evento compatível com ${KIND_LABEL[missing].toLowerCase()}.`;
  }
  if (program.events.includes('custom') && program.customMessage.trim() === '') {
    errors.customMessage = 'Escreva a mensagem personalizada.';
  }
  const value = validateValue(program.value);
  if (value) errors.value = value;
  if (!between(program.quantity, LIMITS.quantity)) {
    errors.quantity = `Use uma quantidade entre ${LIMITS.quantity.min} e ${LIMITS.quantity.max}.`;
  }
  const interval = validateInterval(program.interval);
  if (interval) errors.interval = interval;
  if (program.startAt !== null) {
    if (!Number.isFinite(program.startAt)) errors.startAt = 'Informe data e horário.';
    else if (program.startAt <= now) errors.startAt = 'Escolha um horário no futuro.';
    else if (program.startAt > now + LIMITS.scheduleAhead) errors.startAt = 'Programe com até 7 dias de antecedência.';
  }
  if (!between(program.order.length, LIMITS.orderLength)) {
    errors.order = `Use entre ${LIMITS.orderLength.min} e ${LIMITS.orderLength.max} caracteres aleatórios.`;
  }
  return errors;
}
