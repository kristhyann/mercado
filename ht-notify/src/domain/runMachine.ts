import type { Run, RunConfig, RunStatus } from './types';

export type RunAction = 'start' | 'pause' | 'resume' | 'cancel' | 'interrupt' | 'fail' | 'complete';

const TRANSITIONS: Record<RunStatus, Partial<Record<RunAction, RunStatus>>> = {
  waiting: { start: 'running', cancel: 'cancelled', interrupt: 'interrupted', fail: 'error' },
  running: {
    pause: 'paused',
    cancel: 'cancelled',
    interrupt: 'interrupted',
    fail: 'error',
    complete: 'completed',
  },
  paused: { resume: 'running', cancel: 'cancelled', complete: 'completed', fail: 'error' },
  interrupted: { resume: 'running', cancel: 'cancelled', complete: 'completed' },
  error: { resume: 'running', cancel: 'cancelled', complete: 'completed' },
  completed: {},
  cancelled: {},
};

export const STATUS_LABEL: Record<RunStatus, string> = {
  waiting: 'Aguardando',
  running: 'Em execução',
  paused: 'Pausado',
  completed: 'Concluído',
  cancelled: 'Cancelado',
  interrupted: 'Interrompido pelo sistema',
  error: 'Erro',
};

export const can = (status: RunStatus, action: RunAction): boolean =>
  TRANSITIONS[status][action] !== undefined;

/** Execuções que ainda ocupam o motor; só pode existir uma por vez. */
export const isOpen = (status: RunStatus): boolean => status !== 'completed' && status !== 'cancelled';

export function createRun(id: string, config: RunConfig, now: number): Run {
  return {
    id,
    config,
    status: 'waiting',
    createdAt: now,
    startedAt: null,
    endedAt: null,
    attempted: 0,
    succeeded: 0,
    failed: 0,
    consecutiveFailures: 0,
    valueCents: 0,
    nextAt: config.startAt,
    remainingMs: null,
    reason: null,
  };
}

/**
 * Aplica uma transição. Devolve null quando ela não é permitida no estado atual.
 * `startDelay` adia o primeiro disparo e só vale para a ação "start".
 */
export function transition(
  run: Run,
  action: RunAction,
  now: number,
  reason: string | null = null,
  startDelay = 0,
): Run | null {
  const status = TRANSITIONS[run.status][action];
  if (!status) return null;
  const next: Run = { ...run, status, reason };
  const manual = run.config.interval.mode === 'manual';
  switch (action) {
    case 'start':
      next.startedAt = now;
      next.nextAt = manual ? null : now + startDelay;
      break;
    case 'pause':
      next.remainingMs = run.nextAt === null ? null : Math.max(0, run.nextAt - now);
      next.nextAt = null;
      break;
    case 'resume':
      // Retoma com um único disparo; os que se perderam na suspensão nunca saem em rajada.
      next.startedAt ??= now;
      next.nextAt = manual ? null : now + (run.remainingMs ?? 0);
      next.remainingMs = null;
      next.consecutiveFailures = 0;
      break;
    case 'interrupt':
    case 'fail':
      next.nextAt = null;
      next.remainingMs = null;
      break;
    case 'cancel':
    case 'complete':
      next.endedAt = now;
      next.nextAt = null;
      next.remainingMs = null;
      break;
  }
  return next;
}
