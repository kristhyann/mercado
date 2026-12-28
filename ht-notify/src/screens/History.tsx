import { ChevronDown, Download, RotateCcw, Search, SlidersHorizontal, Trash2 } from 'lucide-react';
import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { EVENTS, KIND_LABEL } from '../domain/events';
import {
  DISPATCH_LABEL,
  EMPTY_FILTER,
  filterHistory,
  type HistoryFilter,
  historyToCsv,
  programFromRecord,
} from '../domain/history';
import { formatCents } from '../domain/money';
import type { HistoryRecord, Kind } from '../domain/types';
import { useApp } from '../ui/context';
import { Button, Field, IconButton, PageTitle } from '../ui/controls';
import { downloadText, fileStamp, formatDate, formatDay, formatTime } from '../ui/format';
import { go } from '../ui/router';
import { Confirm } from '../ui/Sheet';

const PAGE = 40;

function useHistory(): HistoryRecord[] | null {
  const { store } = useApp();
  const [records, setRecords] = useState<HistoryRecord[] | null>(null);
  useEffect(() => {
    let alive = true;
    const load = () =>
      store.attempt(async () => {
        const next = await store.repository.history();
        if (alive) setRecords(next);
      });
    void load();
    const stop = store.bus.subscribe((topic) => {
      if (topic === 'history') void load();
    });
    return () => {
      alive = false;
      stop();
    };
  }, [store]);
  return records;
}

const STATUS_STYLE = { pending: 'text-muted', sent: 'text-ok', failed: 'text-bad' } as const;

function Row({ record, onDelete }: { record: HistoryRecord; onDelete: () => void }) {
  const { store } = useApp();
  const reuse = async () => {
    const run = record.runId ? await store.repository.getRun(record.runId) : null;
    const { platforms, settings } = store.get();
    store.updateProgram(programFromRecord(record, run, platforms, store.activePlatform, settings));
    store.toasts.show('Configuração carregada');
    go('notificacoes');
  };
  const details: [string, string][] = [
    ['Mensagem', record.message],
    ['Evento', EVENTS[record.event].label],
    ['Data e horário', `${formatDate(record.at)}, ${formatTime(record.at)}`],
    ['Execução', record.runId ? `${record.runId}, disparo ${record.seq + 1}` : 'Teste avulso'],
    ...(record.reason ? ([['Motivo da falha', record.reason]] satisfies [string, string][]) : []),
  ];
  return (
    <li data-testid="record">
      <details className="group">
        <summary className="flex cursor-pointer list-none items-center gap-3 py-3 [&::-webkit-details-marker]:hidden">
          <span
            aria-hidden
            className="h-9 w-1.5 shrink-0 rounded-full"
            style={{ backgroundColor: record.platformColor }}
          />
          <span className="min-w-0 flex-1">
            <span className="block truncate font-semibold">{record.platformName}</span>
            <span className="block truncate text-sm text-muted">{record.orderCode}</span>
          </span>
          <span className="text-right">
            <span className="block font-semibold tabular-nums">{formatCents(record.valueCents)}</span>
            <span className="block text-sm text-muted tabular-nums">
              {KIND_LABEL[record.kind]}, {formatTime(record.at)}
            </span>
          </span>
          <ChevronDown size={18} aria-hidden className="shrink-0 text-muted transition group-open:rotate-180" />
        </summary>
        <div className="pb-4 pl-4.5">
          <p className={`mb-3 text-sm font-semibold ${STATUS_STYLE[record.status]}`}>{DISPATCH_LABEL[record.status]}</p>
          <dl className="space-y-2 text-sm">
            {details.map(([label, value]) => (
              <div key={label}>
                <dt className="text-muted">{label}</dt>
                <dd className="break-words whitespace-pre-line">{value}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button icon={RotateCcw} onClick={() => void reuse()}>
              Reutilizar configuração
            </Button>
            <Button tone="quiet" icon={Trash2} onClick={onDelete}>
              Excluir
            </Button>
          </div>
        </div>
      </details>
    </li>
  );
}

export function History() {
  const { store } = useApp();
  const records = useHistory();
  const [filter, setFilter] = useState<HistoryFilter>(EMPTY_FILTER);
  const [showFilters, setShowFilters] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const [confirming, setConfirming] = useState<'all' | 'filtered' | null>(null);
  const deferred = useDeferredValue(filter);
  const shown = useMemo(() => filterHistory(records ?? [], deferred), [records, deferred]);
  const patch = (change: Partial<HistoryFilter>) => {
    setFilter((current) => ({ ...current, ...change }));
    setLimit(PAGE);
  };

  const names = useMemo(
    () => [...new Map((records ?? []).map((record) => [record.platformId, record.platformName]))],
    [records],
  );
  const days = useMemo(() => {
    const groups = new Map<string, HistoryRecord[]>();
    for (const record of shown.slice(0, limit)) {
      const key = fileStamp(record.at);
      const group = groups.get(key);
      if (group) group.push(record);
      else groups.set(key, [record]);
    }
    return [...groups];
  }, [shown, limit]);

  const filtering = JSON.stringify(filter) !== JSON.stringify(EMPTY_FILTER);
  const remove = (ids: string[], message: string) =>
    void store.attempt(() => store.repository.deleteHistory(ids), message);

  return (
    <>
      <PageTitle title="Histórico" note="Registros simulados, sem valor financeiro." />

      {records === null && <p className="py-10 text-center text-muted">Carregando registros</p>}
      {records?.length === 0 && (
        <div className="rounded-2xl border border-line bg-surface p-8 text-center">
          <p className="font-semibold">Nenhum disparo registrado</p>
          <p className="mt-1 mb-5 text-muted">Envie um teste ou inicie uma execução para vê-la aqui.</p>
          <Button tone="primary" onClick={() => go('inicio')}>
            Ir para o Início
          </Button>
        </div>
      )}
      {records && records.length > 0 && (
        <>
          <search className="space-y-3">
            <div className="relative">
              <Search size={18} aria-hidden className="absolute top-3.5 left-3.5 text-muted" />
              <input
                type="search"
                aria-label="Pesquisar no histórico"
                placeholder="Pedido, plataforma ou mensagem"
                className="field pl-11!"
                value={filter.query}
                onChange={(event) => patch({ query: event.target.value })}
              />
            </div>
            {showFilters && (
              <div className="grid gap-3 min-[22.5rem]:grid-cols-2 lg:grid-cols-4">
                <Field label="Plataforma">
                  {(props) => (
                    <select
                      {...props}
                      className="field"
                      value={filter.platformId ?? ''}
                      onChange={(event) => patch({ platformId: event.target.value || null })}
                    >
                      <option value="">Todas</option>
                      {names.map(([id, name]) => (
                        <option key={id} value={id}>
                          {name}
                        </option>
                      ))}
                    </select>
                  )}
                </Field>
                <Field label="Tipo">
                  {(props) => (
                    <select
                      {...props}
                      className="field"
                      value={filter.kind ?? ''}
                      onChange={(event) => patch({ kind: (event.target.value || null) as Kind | null })}
                    >
                      <option value="">Todos</option>
                      <option value="sale">{KIND_LABEL.sale}</option>
                      <option value="commission">{KIND_LABEL.commission}</option>
                    </select>
                  )}
                </Field>
                {(['from', 'to'] as const).map((key) => (
                  <Field key={key} label={key === 'from' ? 'De' : 'Até'}>
                    {(props) => (
                      <input
                        {...props}
                        type="date"
                        className="field min-w-0 px-2.5!"
                        value={filter[key]}
                        onChange={(event) => patch({ [key]: event.target.value })}
                      />
                    )}
                  </Field>
                ))}
              </div>
            )}
          </search>

          <div className="mt-2 mb-3 flex items-center">
            <p className="mr-auto text-sm text-muted" role="status" data-testid="history-count">
              {shown.length} {shown.length === 1 ? 'registro' : 'registros'}
            </p>
            {filtering && (
              <Button tone="quiet" className="px-3! text-sm" onClick={() => setFilter(EMPTY_FILTER)}>
                Limpar filtros
              </Button>
            )}
            <IconButton
              icon={SlidersHorizontal}
              label="Filtros"
              aria-expanded={showFilters}
              className="aria-expanded:bg-sunken aria-expanded:text-ink"
              onClick={() => setShowFilters(!showFilters)}
            />
            <IconButton
              icon={Download}
              label="Exportar CSV"
              disabled={shown.length === 0}
              onClick={() =>
                downloadText(
                  `ht-notify-historico-simulado-${fileStamp(Date.now())}.csv`,
                  historyToCsv(shown),
                  'text/csv;charset=utf-8',
                )
              }
            />
            <IconButton
              icon={Trash2}
              label={filtering ? 'Excluir filtrados' : 'Limpar histórico'}
              disabled={shown.length === 0}
              onClick={() => setConfirming(filtering ? 'filtered' : 'all')}
            />
          </div>

          {shown.length === 0 && <p className="py-10 text-center text-muted">Nada encontrado com estes filtros.</p>}
          {days.map(([day, group]) => (
            <section key={day} className="mb-6">
              <h2 className="text-sm font-semibold text-muted first-letter:uppercase">
                {formatDay(group[0]?.at ?? 0)}
              </h2>
              <ul className="mt-2 divide-y divide-line rounded-2xl border border-line bg-surface px-4">
                {group.map((record) => (
                  <Row key={record.id} record={record} onDelete={() => remove([record.id], 'Registro excluído')} />
                ))}
              </ul>
            </section>
          ))}
          {shown.length > limit && (
            <Button className="w-full" onClick={() => setLimit(limit + PAGE)}>
              Mostrar mais
            </Button>
          )}
        </>
      )}

      {confirming && (
        <Confirm
          title={
            confirming === 'all'
              ? 'Limpar todo o histórico?'
              : `Excluir ${shown.length} ${shown.length === 1 ? 'registro' : 'registros'}?`
          }
          text="Esta ação não pode ser desfeita. Exporte antes se quiser guardar uma cópia."
          confirm="Excluir"
          onClose={() => setConfirming(null)}
          onConfirm={() => {
            if (confirming === 'filtered') {
              remove(
                shown.map((record) => record.id),
                'Registros excluídos',
              );
              setFilter(EMPTY_FILTER);
            } else void store.attempt(() => store.repository.clearHistory(), 'Histórico limpo');
          }}
        />
      )}
    </>
  );
}
