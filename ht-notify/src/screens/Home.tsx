import { BellRing, CalendarPlus, Pause, Play, Send, SlidersHorizontal, X } from 'lucide-react';
import { useState } from 'react';
import { EVENTS, KIND_MODE_LABEL } from '../domain/events';
import { formatCents } from '../domain/money';
import { projectedEnd, projectedTotal } from '../domain/planner';
import { can, isOpen, STATUS_LABEL } from '../domain/runMachine';
import type { Run, RunStatus } from '../domain/types';
import { useApp, useNow } from '../ui/context';
import { ActionButton, Button } from '../ui/controls';
import { describeInterval, formatCountdown, formatDateTime, formatEnd, formatMoneyRange, formatTime } from '../ui/format';
import { InstallButton } from '../ui/InstallButton';
import { PlatformSwitcher } from '../ui/platform';
import { go } from '../ui/router';
import { Confirm } from '../ui/Sheet';

const STATUS_DOT: Record<RunStatus, string> = {
  waiting: 'bg-white/60',
  running: 'bg-signal',
  paused: 'bg-white/60',
  completed: 'bg-[#58d3a0]',
  cancelled: 'bg-white/60',
  interrupted: 'bg-[#ff9187]',
  error: 'bg-[#ff9187]',
};

function Countdown({ run }: { run: Run | null }) {
  const now = useNow(250);
  let main = '--:--';
  let label = 'Nenhum disparo previsto';
  if (run?.nextAt != null) {
    main = formatCountdown(run.nextAt - now);
    label = `Próximo disparo às ${formatTime(run.nextAt)}`;
    if (run.status === 'waiting') label = `Início em ${formatDateTime(run.nextAt)}`;
  } else if (run?.status === 'paused' && run.remainingMs !== null) {
    main = formatCountdown(run.remainingMs);
    label = 'Tempo que falta ao continuar';
  } else if (run?.status === 'running') {
    main = `${run.config.quantity - run.attempted}`;
    label = 'Disparos manuais disponíveis';
  } else if (run?.endedAt) {
    label = `Encerrado em ${formatDateTime(run.endedAt)}`;
  }
  return (
    <div role="timer" aria-live="off">
      <p className="text-6xl font-bold tracking-tighter tabular-nums sm:text-7xl">{main}</p>
      <p className="mt-1 text-sm text-white/75">{label}</p>
    </div>
  );
}

/** A fita: um traço por disparo (ou por grupo, em execuções grandes). */
function ShotStrip({ run, total }: { run: Run | null; total: number }) {
  const bars = Math.min(total, 60);
  const done = run?.attempted ?? 0;
  const at = (count: number) => Math.round((count / total) * bars);
  const failedFrom = at(done - (run?.failed ?? 0));
  const current = run?.status === 'running' ? at(done) : -1;
  return (
    <div
      role="progressbar"
      aria-label="Progresso da execução"
      aria-valuemin={0}
      aria-valuemax={total}
      aria-valuenow={done}
      aria-valuetext={`${done} de ${total} disparos`}
      className="flex h-11 items-end gap-[3px]"
    >
      {Array.from({ length: bars }, (_, index) => {
        let look = 'h-1/3 bg-white/25';
        if (index < at(done)) look = index < failedFrom ? 'h-full bg-signal' : 'h-full bg-[#ff9187]';
        else if (index === current) look = 'h-2/3 bg-signal next-shot';
        return (
          <span key={index} className={`max-w-3 min-w-0 flex-1 rounded-full transition-all duration-300 ${look}`} />
        );
      })}
    </div>
  );
}

function PermissionNotice() {
  const { store, state } = useApp();
  if (state.permission === 'granted') return null;
  const text = {
    default: 'Autorize as notificações para começar a disparar.',
    denied: 'As notificações estão bloqueadas. Libere nas permissões deste site e volte ao app.',
    unsupported: 'Este navegador não oferece notificações. No iPhone, instale o app na Tela de Início.',
  }[state.permission];
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface p-4">
      <p className="flex min-w-56 flex-1 items-center gap-3 font-medium">
        <BellRing size={22} className="shrink-0" aria-hidden />
        {text}
      </p>
      {state.permission === 'default' && (
        <ActionButton tone="primary" action={store.requestPermission}>
          Autorizar notificações
        </ActionButton>
      )}
    </div>
  );
}

export function Home() {
  const { store, state } = useApp();
  const [canceling, setCanceling] = useState(false);
  const { run, program } = state;
  const active = run && isOpen(run.status) ? run : null;
  const config = active?.config ?? program;
  const total = run?.config.quantity ?? program.quantity;
  const attempted = run?.attempted ?? 0;

  const end = run && projectedEnd(run);

  const stats: [string, string | number][] = [
    ['Programadas', total],
    ['Aceitas pela API', run?.succeeded ?? 0],
    ['Restantes', total - attempted],
    ['Falhas', run?.failed ?? 0],
  ];

  return (
    <>
      <div className="mb-5 flex items-center justify-between gap-3">
        <PlatformSwitcher />
        <InstallButton className="max-sm:w-12 max-sm:px-0 max-sm:text-[0px]" />
      </div>
      <PermissionNotice />

      <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr] lg:items-start">
        <section aria-label="Execução" className="rounded-3xl bg-console p-5 text-white sm:p-7">
          <p className="mb-5 flex items-center gap-2 font-semibold" role="status" data-testid="run-status">
            <span className={`size-2.5 rounded-full ${STATUS_DOT[run?.status ?? 'waiting']}`} aria-hidden />
            {STATUS_LABEL[run?.status ?? 'waiting']}
          </p>
          <Countdown run={run} />
          <div className="mt-6">
            <ShotStrip run={run} total={total} />
            <p className="mt-2 text-sm text-white/75 tabular-nums" data-testid="run-progress">
              {attempted} de {total} disparos
            </p>
            {end && (
              <p className="mt-1 text-sm text-white/75 tabular-nums">
                Término previsto {end.min === end.max ? 'em' : 'entre'} {formatEnd(end)}
              </p>
            )}
          </div>
          {run?.reason && <p className="mt-4 rounded-xl bg-white/10 p-3 text-sm">{run.reason}</p>}

          <div className="mt-6 flex flex-wrap gap-2 *:grow">
            {!active && (
              <ActionButton tone="primary" icon={Play} action={store.launch}>
                Iniciar
              </ActionButton>
            )}
            {active && can(active.status, 'start') && (
              <ActionButton tone="primary" icon={Play} action={() => store.start(active.id)}>
                {active.nextAt ? 'Iniciar agora' : 'Iniciar'}
              </ActionButton>
            )}
            {active?.status === 'running' && active.config.interval.mode === 'manual' && (
              <ActionButton tone="primary" icon={Send} action={() => store.fireManual(active.id)}>
                Disparar
              </ActionButton>
            )}
            {active && can(active.status, 'pause') && (
              <ActionButton tone="console" icon={Pause} action={() => store.pause(active.id)}>
                Pausar
              </ActionButton>
            )}
            {active && can(active.status, 'resume') && (
              <ActionButton tone="primary" icon={Play} action={() => store.resume(active.id)}>
                Continuar
              </ActionButton>
            )}
            {active && (
              <Button tone="console" icon={X} onClick={() => setCanceling(true)}>
                Cancelar
              </Button>
            )}
          </div>
        </section>

        <div>
          <p className="text-sm text-muted">Valor total simulado</p>
          <p className="text-4xl font-bold tracking-tight tabular-nums" data-testid="run-value">
            {formatCents(run?.valueCents ?? 0)}
          </p>
          <p className="mt-1 text-sm text-muted">
            Demonstração, sem dinheiro real. Previsto:{' '}
            <span className="whitespace-nowrap">
              {formatMoneyRange(projectedTotal(run?.config.value ?? program.value, total))}
            </span>
          </p>
          <dl className="mt-5 grid grid-cols-2 gap-x-6 border-t border-line">
            {stats.map(([label, value]) => (
              <div key={label} className="flex flex-col-reverse border-b border-line py-3">
                <dt className="text-sm text-muted">{label}</dt>
                <dd className="text-2xl font-bold tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      <section className="mt-7 border-t border-line pt-5" aria-label="Programação atual">
        <h2 className="text-lg font-bold tracking-tight">
          {active ? 'Configuração desta execução' : 'Próxima programação'}
        </h2>
        <p className="mt-1 text-muted">
          {store.platform(config.platformId).name}: {config.quantity}{' '}
          {config.quantity === 1 ? 'notificação' : 'notificações'}, {describeInterval(config.interval)}.{' '}
          {KIND_MODE_LABEL[config.kindMode]}, {config.events.map((event) => EVENTS[event].label).join(', ')}.
        </p>
        <div className="mt-4 flex flex-wrap gap-2 *:grow sm:*:grow-0">
          <ActionButton icon={Send} action={store.sendTest}>
            Enviar notificação de teste
          </ActionButton>
          <Button
            icon={CalendarPlus}
            onClick={() => {
              store.newProgram();
              go('notificacoes');
            }}
          >
            Criar nova programação
          </Button>
          {!active && (
            <Button tone="quiet" icon={SlidersHorizontal} onClick={() => go('notificacoes')}>
              Ajustar atual
            </Button>
          )}
        </div>
      </section>

      {canceling && active && (
        <Confirm
          title="Cancelar execução?"
          text={`Os ${active.config.quantity - active.attempted} disparos restantes não serão feitos. O histórico é mantido.`}
          confirm="Cancelar execução"
          onClose={() => setCanceling(false)}
          onConfirm={() => void store.cancel(active.id)}
        />
      )}
    </>
  );
}
