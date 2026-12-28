import { BellRing, ChevronDown, ChevronRight, Minus, Pause, Play, Plus, Send, X } from 'lucide-react';
import { type ReactNode, useEffect, useState } from 'react';
import { EVENTS, withKindMode } from '../domain/events';
import { LIMITS } from '../domain/limits';
import { formatCents } from '../domain/money';
import { projectedDuration, projectedEnd, projectedTotal } from '../domain/planner';
import { can, isOpen, STATUS_LABEL } from '../domain/runMachine';
import type { KindMode, Program, Run, RunStatus } from '../domain/types';
import { validateProgram } from '../domain/validation';
import { useApp, useNow, useSecondsUntil } from '../ui/context';
import { ActionButton, Button, ErrorNote, IconButton, Segmented } from '../ui/controls';
import {
  describeInterval,
  formatCountdown,
  formatDateTime,
  formatDuration,
  formatEnd,
  formatMoneyRange,
  formatRange,
  formatTime,
} from '../ui/format';
import { InstallButton } from '../ui/InstallButton';
import { MoneyInput, NumberInput } from '../ui/inputs';
import { QUICK_INTERVALS, stepQuantity } from '../ui/options';
import { NotificationPreview, PlatformSwitcher } from '../ui/platform';
import { previewOf } from '../ui/preview';
import { go } from '../ui/router';
import { Confirm } from '../ui/Sheet';

const STATUS_DOT: Record<RunStatus, string> = {
  waiting: 'bg-control',
  running: 'bg-signal',
  paused: 'bg-control',
  completed: 'bg-ok',
  cancelled: 'bg-control',
  interrupted: 'bg-bad',
  error: 'bg-bad',
};

function PermissionNotice() {
  const { store, state } = useApp();
  if (state.permission === 'granted') return null;
  const text = {
    default: 'Autorize as notificações para começar.',
    denied: 'Notificações bloqueadas. Libere nas permissões deste site e volte ao app.',
    unsupported: 'Este navegador não oferece notificações. No iPhone, instale o app na Tela de Início.',
  }[state.permission];
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-surface py-2.5 pr-2.5 pl-4 text-sm font-medium">
      <BellRing size={20} className="shrink-0" aria-hidden />
      <p className="min-w-32 flex-1">{text}</p>
      {state.permission === 'default' && <ActionButton action={store.requestPermission}>Autorizar</ActionButton>}
    </div>
  );
}

// ---- Montar e iniciar -----------------------------------------------------

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-14 flex-wrap items-center justify-between gap-x-3">
      <span className="font-medium">{label}</span>
      {children}
    </div>
  );
}

/** Mostra uma escolha feita nas opções avançadas e leva até ela. */
function AdvancedValue({ label, children }: { label: string; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={() => go('notificacoes')}
      className="-mr-1 flex min-h-11 max-w-[65%] min-w-0 items-center gap-1 rounded-lg pl-2 font-semibold"
    >
      <span className="sr-only">{label}: </span>
      <span className="truncate">{children}</span>
      <ChevronRight size={18} className="shrink-0 text-muted" aria-hidden />
    </button>
  );
}

function IntervalSelect({ program }: { program: Program }) {
  const { store } = useApp();
  const { interval } = program;
  const preset = interval.mode === 'fixed' && QUICK_INTERVALS.some((item) => item.ms === interval.ms);
  const current = interval.mode === 'manual' ? 'manual' : preset ? String(interval.ms) : 'current';
  return (
    <select
      aria-label="Intervalo"
      className="inline-field -mr-1 max-w-44 min-[25rem]:max-w-56"
      value={current}
      onChange={({ target }) => {
        if (target.value === 'custom') go('notificacoes');
        else if (target.value === 'manual') store.updateProgram({ interval: { mode: 'manual' } });
        else store.updateProgram({ interval: { mode: 'fixed', ms: Number(target.value) } });
      }}
    >
      {current === 'current' && <option value="current">{describeInterval(interval)}</option>}
      {QUICK_INTERVALS.map(({ ms, name }) => (
        <option key={ms} value={ms}>
          {name}
        </option>
      ))}
      <option value="manual">Manual, a cada toque</option>
      <option value="custom">Personalizar…</option>
    </select>
  );
}

function Composer() {
  const { store, state } = useApp();
  const { program } = state;
  const platform = store.platform(program.platformId);
  const errors = validateProgram(program, useNow(30_000));
  const error = Object.values(errors)[0];
  const duration = projectedDuration(program.interval, program.quantity, program.firstShot);
  const update = store.updateProgram;
  const mixed: KindMode = program.kindMode === 'random' ? 'random' : 'alternate';
  const kinds: { value: KindMode; label: string }[] = [
    { value: 'sale', label: 'Venda' },
    { value: 'commission', label: 'Comissão' },
    { value: mixed, label: mixed === 'random' ? 'Aleatório' : 'Alternado' },
  ];
  const step = (direction: 1 | -1) =>
    update({ quantity: Math.min(LIMITS.quantity.max, stepQuantity(program.quantity, direction)) });

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_20rem] lg:items-start lg:gap-8">
      <div className="lg:order-2">
        <NotificationPreview platform={platform} content={previewOf(program, platform)} />
      </div>
      <section aria-label="Programação">
        <Segmented
          label="Tipo de recebimento"
          hideLabel
          value={program.kindMode}
          options={kinds}
          onChange={(kindMode) => update(withKindMode(program, kindMode))}
        />
        <div className="mt-3 divide-y divide-line rounded-2xl border border-line bg-surface px-4">
          <Row label="Valor">
            {program.value.mode === 'fixed' ? (
              <MoneyInput
                aria-label="Valor de cada notificação"
                aria-invalid={Boolean(errors.value)}
                className="inline-field -mr-2 w-40 max-w-full"
                cents={program.value.cents}
                onChange={(cents) => update({ value: { mode: 'fixed', cents } })}
              />
            ) : (
              <AdvancedValue label="Editar valores">
                {program.value.mode === 'list'
                  ? `Lista com ${program.value.cents.length}`
                  : formatMoneyRange({ min: program.value.minCents, max: program.value.maxCents })}
              </AdvancedValue>
            )}
          </Row>
          <Row label="Quantidade">
            <div className="-mr-2 flex items-center">
              <IconButton
                icon={Minus}
                label="Diminuir quantidade"
                disabled={program.quantity <= LIMITS.quantity.min}
                onClick={() => step(-1)}
              />
              <NumberInput
                aria-label="Quantidade de notificações"
                aria-invalid={Boolean(errors.quantity)}
                className="inline-field w-14 text-center!"
                {...LIMITS.quantity}
                value={program.quantity}
                onChange={(quantity) => update({ quantity })}
              />
              <IconButton
                icon={Plus}
                label="Aumentar quantidade"
                disabled={program.quantity >= LIMITS.quantity.max}
                onClick={() => step(1)}
              />
            </div>
          </Row>
          <Row label="Intervalo">
            <IntervalSelect program={program} />
          </Row>
          <Row label="Mais opções">
            <AdvancedValue label="Mais opções">
              {program.startAt === null
                ? program.events.map((event) => EVENTS[event].label).join(', ') || 'Escolher eventos'
                : Number.isFinite(program.startAt)
                  ? `Início ${formatDateTime(program.startAt)}`
                  : 'Definir início'}
            </AdvancedValue>
          </Row>
        </div>

        <div className="mt-3 min-h-5 text-sm">
          {error ? (
            <ErrorNote>{error}</ErrorNote>
          ) : (
            <p className="text-muted tabular-nums" data-testid="summary">
              Total simulado de {formatMoneyRange(projectedTotal(program.value, program.quantity))}
              {duration && duration.max > 0 && ` em ${formatRange(duration, formatDuration)}`}
            </p>
          )}
        </div>
        <div className="sticky bottom-[calc(3.5rem+env(safe-area-inset-bottom))] mt-1 flex flex-wrap gap-2 bg-bg py-2 lg:static">
          <ActionButton tone="primary" icon={Play} className="flex-1" disabled={Boolean(error)} action={store.launch}>
            {program.startAt === null ? 'Iniciar' : 'Programar início'}
          </ActionButton>
          <ActionButton icon={Send} aria-label="Testar notificação" action={store.sendTest}>
            Testar
          </ActionButton>
        </div>
      </section>
    </div>
  );
}

// ---- Acompanhar -----------------------------------------------------------

function Stats({ run }: { run: Run }) {
  const stats: [string, number][] = [
    ['Programadas', run.config.quantity],
    ['Aceitas', run.succeeded],
    ['Restantes', run.config.quantity - run.attempted],
    ['Falhas', run.failed],
  ];
  return (
    <dl className="flex flex-wrap justify-between gap-2">
      {stats.map(([label, value]) => (
        <div key={label} className="flex flex-col-reverse">
          <dt className="text-[0.6875rem] text-muted min-[25rem]:text-xs">{label}</dt>
          <dd className="text-xl font-bold tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Countdown({ run }: { run: Run }) {
  const seconds = useSecondsUntil(run.nextAt);
  let main = '--:--';
  let label = '';
  if (run.nextAt !== null && seconds !== null) {
    main = formatCountdown(seconds * 1000);
    label =
      run.status === 'waiting'
        ? `Início em ${formatDateTime(run.nextAt)}`
        : `Próximo disparo às ${formatTime(run.nextAt)}`;
  } else if (run.status === 'paused' && run.remainingMs !== null) {
    main = formatCountdown(run.remainingMs);
    label = 'Tempo que falta ao continuar';
  } else if (run.status === 'running' && run.config.interval.mode === 'manual') {
    main = String(run.config.quantity - run.attempted);
    label = 'Disparos manuais disponíveis';
  } else if (run.status === 'running') {
    label = 'Concluindo o último disparo';
  } else if (run.status === 'waiting') {
    label = 'Pronta para iniciar';
  }
  return (
    <div role="timer" aria-live="off">
      <p className="text-5xl font-bold tracking-tighter tabular-nums">{main}</p>
      <p className="mt-1 text-sm text-muted">{label}</p>
    </div>
  );
}

/** A fita: um traço por disparo, ou por grupo em execuções grandes. */
function ShotStrip({ run }: { run: Run }) {
  const total = run.config.quantity;
  const bars = Math.min(total, 50);
  const at = (count: number) => Math.round((count / total) * bars);
  const failedFrom = at(run.attempted - run.failed);
  const current = run.status === 'running' ? at(run.attempted) : -1;
  return (
    <div
      role="progressbar"
      aria-label="Progresso da execução"
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={run.attempted}
      aria-valuetext={`${run.attempted} de ${total} disparos`}
      className="flex h-8 items-end gap-[3px]"
    >
      {Array.from({ length: bars }, (_, index) => {
        let look = 'h-1/3 bg-control/50';
        if (index < at(run.attempted)) look = index < failedFrom ? 'h-full bg-signal' : 'h-full bg-bad';
        else if (index === current) look = 'h-2/3 bg-signal next-shot';
        return <span key={index} className={`min-w-0 flex-1 rounded-full ${look}`} />;
      })}
    </div>
  );
}

function StatusLine({ run }: { run: Run }) {
  return (
    <span className="flex min-w-0 items-center gap-2 font-semibold">
      <span className={`size-2.5 shrink-0 rounded-full ${STATUS_DOT[run.status]}`} aria-hidden />
      <span role="status" data-testid="run-status">
        {STATUS_LABEL[run.status]}
      </span>
    </span>
  );
}

const Progress = ({ run }: { run: Run }) => (
  <span className="text-sm whitespace-nowrap text-muted tabular-nums" data-testid="run-progress">
    {run.attempted} de {run.config.quantity} disparos
  </span>
);

const SimulatedValue = ({ run }: { run: Run }) => (
  <span className="font-bold whitespace-nowrap tabular-nums" data-testid="run-value">
    {formatCents(run.valueCents)}
  </span>
);

function ActiveRun({ run }: { run: Run }) {
  const { store } = useApp();
  const [canceling, setCanceling] = useState(false);
  const { config, status } = run;
  const end = projectedEnd(run);
  return (
    <section aria-label="Execução" className="mx-auto max-w-xl rounded-2xl border border-line bg-surface p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-3">
        <StatusLine run={run} />
        <Progress run={run} />
      </div>
      <Countdown run={run} />
      <div className="mt-5">
        <ShotStrip run={run} />
        {end && <p className="mt-2 text-sm text-muted tabular-nums">Término previsto: {formatEnd(end)}</p>}
      </div>
      {run.reason && <p className="mt-4 rounded-xl bg-sunken p-3 text-sm">{run.reason}</p>}

      <div className="mt-5 flex flex-wrap gap-2 *:flex-1 *:px-3!">
        {can(status, 'start') && (
          <ActionButton tone="primary" icon={Play} action={() => store.start(run.id)}>
            {run.nextAt ? 'Iniciar agora' : 'Iniciar'}
          </ActionButton>
        )}
        {status === 'running' && config.interval.mode === 'manual' && (
          <ActionButton tone="primary" icon={Send} action={() => store.fireManual(run.id)}>
            Disparar
          </ActionButton>
        )}
        {can(status, 'pause') && (
          <ActionButton icon={Pause} action={() => store.pause(run.id)}>
            Pausar
          </ActionButton>
        )}
        {can(status, 'resume') && (
          <ActionButton tone="primary" icon={Play} action={() => store.resume(run.id)}>
            Continuar
          </ActionButton>
        )}
        <Button icon={X} onClick={() => setCanceling(true)}>
          Cancelar
        </Button>
      </div>

      <div className="mt-5 border-t border-line pt-4">
        <p className="mb-3 flex flex-wrap items-baseline justify-between gap-3">
          <span className="text-sm text-muted">Total simulado</span>
          <span className="text-xl">
            <SimulatedValue run={run} />
          </span>
        </p>
        <Stats run={run} />
        <p className="mt-4 text-sm text-muted">
          {config.platform.name}, {describeInterval(config.interval)}. Mantenha o app aberto.
        </p>
      </div>

      {canceling && (
        <Confirm
          title="Cancelar execução?"
          text={`Os ${config.quantity - run.attempted} disparos restantes não serão feitos. O histórico é mantido.`}
          confirm="Cancelar execução"
          onClose={() => setCanceling(false)}
          onConfirm={() => void store.cancel(run.id)}
        />
      )}
    </section>
  );
}

function LastRun({ run }: { run: Run }) {
  return (
    <details className="group mb-4 rounded-2xl border border-line bg-surface">
      <summary className="flex cursor-pointer list-none items-center gap-3 rounded-2xl px-4 py-2.5 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1">
          <StatusLine run={run} />
          <Progress run={run} />
        </span>
        <span className="text-right">
          <span className="block">
            <SimulatedValue run={run} />
          </span>
          <span className="block text-sm text-muted">simulado</span>
        </span>
        <ChevronDown size={18} aria-hidden className="shrink-0 text-muted transition group-open:rotate-180" />
      </summary>
      <div className="px-4 pt-2 pb-4">
        <Stats run={run} />
        {run.endedAt && <p className="mt-3 text-sm text-muted">Encerrada em {formatDateTime(run.endedAt)}</p>}
      </div>
    </details>
  );
}

export function Home() {
  const { run } = useApp().state;
  const active = run !== null && isOpen(run.status);
  // Iniciar ou encerrar troca o conteúdo da tela: volta ao topo para mostrar o estado.
  useEffect(() => {
    // Com chaves: em navegadores novos scrollTo devolve uma Promise, que o React tomaria por limpeza.
    window.scrollTo(0, 0);
  }, [active]);
  return (
    <>
      <h1 className="sr-only">Início</h1>
      <div className="mb-4 flex items-center justify-between gap-3">
        <PlatformSwitcher disabled={active} />
        <InstallButton compact />
      </div>
      <PermissionNotice />
      {run && !active && <LastRun key={run.id} run={run} />}
      {active ? <ActiveRun run={run} /> : <Composer />}
    </>
  );
}
