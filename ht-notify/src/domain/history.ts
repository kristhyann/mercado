import { DEMO_NOTICE } from './backup';
import { EVENTS, KIND_LABEL } from './events';
import { newProgram } from './defaults';
import { DEMO_LINE } from './message';
import { formatCents } from './money';
import type { DispatchStatus, HistoryRecord, Kind, Platform, Program, Run, Settings } from './types';

export const DISPATCH_LABEL: Record<DispatchStatus, string> = {
  pending: 'Em andamento',
  sent: 'Aceito pela API',
  failed: 'Falhou',
};

export interface HistoryFilter {
  query: string;
  platformId: string | null;
  kind: Kind | null;
  /** Datas locais AAAA-MM-DD, inclusivas; vazio = sem limite. */
  from: string;
  to: string;
}

export const EMPTY_FILTER: HistoryFilter = { query: '', platformId: null, kind: null, from: '', to: '' };

const fold = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

const dayBound = (date: string, addDays: number): number | null => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  return match ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + addDays).getTime() : null;
};

export function filterHistory(records: readonly HistoryRecord[], filter: HistoryFilter): HistoryRecord[] {
  const query = fold(filter.query.trim());
  const from = dayBound(filter.from, 0) ?? -Infinity;
  const to = dayBound(filter.to, 1) ?? Infinity;
  return records.filter(
    (record) =>
      (filter.platformId === null || record.platformId === filter.platformId) &&
      (filter.kind === null || record.kind === filter.kind) &&
      record.at >= from &&
      record.at < to &&
      (query === '' ||
        fold(`${record.platformName} ${record.title} ${record.message} ${record.orderCode} ${record.runId ?? ''}`).includes(
          query,
        )),
  );
}

/** Aspas sempre, e apóstrofo antes de caracteres que planilhas interpretam como fórmula. */
const cell = (value: string | number): string => {
  const text = String(value);
  return `"${(/^[=+\-@\t\r]/.test(text) ? `'${text}` : text).replaceAll('"', '""')}"`;
};

export function historyToCsv(records: readonly HistoryRecord[]): string {
  const header = [
    'Aviso', 'Data', 'Horário', 'Plataforma', 'Tipo', 'Evento', 'Valor simulado', 'Pedido simulado',
    'Mensagem', 'Execução', 'Status do disparo', 'Motivo da falha',
  ];
  const rows = records.map((record) => {
    const date = new Date(record.at);
    return [
      'SIMULADO',
      date.toLocaleDateString('pt-BR'),
      date.toLocaleTimeString('pt-BR'),
      record.platformName,
      KIND_LABEL[record.kind],
      EVENTS[record.event].label,
      formatCents(record.valueCents),
      record.orderCode,
      record.message.replace(`\n${DEMO_LINE}`, ` (${DEMO_LINE})`),
      record.runId ?? 'Teste',
      DISPATCH_LABEL[record.status],
      record.reason ?? '',
    ];
  });
  // BOM para o Excel reconhecer os acentos.
  return `\ufeff${[[DEMO_NOTICE], header, ...rows].map((row) => row.map(cell).join(';')).join('\r\n')}\r\n`;
}

/** Recria uma programação a partir de um registro, mesmo que a execução original já não exista. */
export function programFromRecord(
  record: HistoryRecord,
  run: Run | null,
  platforms: readonly Platform[],
  fallback: Platform,
  settings: Settings,
): Program {
  const platform = platforms.find((item) => item.id === record.platformId) ?? fallback;
  const base = newProgram(platform, settings);
  if (!run) {
    return {
      ...base,
      kindMode: record.kind,
      events: [record.event],
      value: { mode: 'fixed', cents: record.valueCents },
    };
  }
  const { kindMode, events, eventPick, customMessage, value, quantity, interval, firstShot, order } = run.config;
  return {
    ...base, kindMode, events, eventPick, customMessage, value, quantity, interval, firstShot, order,
  };
}
