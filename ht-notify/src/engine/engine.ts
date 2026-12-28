import type { Bus } from '../data/bus';
import { describeStorageError, type Database } from '../data/db';
import type { Repository } from '../data/repository';
import { LIMITS, MAX_CONSECUTIVE_FAILURES, SUSPENSION_THRESHOLD } from '../domain/limits';
import { renderMessage } from '../domain/message';
import { generateOrderCode } from '../domain/orderCode';
import { parseHistory, parseRun, parseSettings } from '../domain/parse';
import { firstDelay, maxInterval, pickEvent, pickInterval, pickKind, pickValue } from '../domain/planner';
import { newId, type RandomInt, secureRandomInt } from '../domain/random';
import { can, createRun, isOpen, transition, type RunAction } from '../domain/runMachine';
import type { HistoryRecord, OrderCodeConfig, Run, RunConfig } from '../domain/types';
import { validateProgram } from '../domain/validation';
import type { Coordinator } from './coordinator';
import type { Notifier, PermissionState } from './notifier';

export interface Clock {
  now(): number;
  setTimeout(callback: () => void, ms: number): number;
  clearTimeout(id: number): void;
}

export const systemClock: Clock = {
  now: () => Date.now(),
  setTimeout: (callback, ms) => window.setTimeout(callback, ms),
  clearTimeout: (id) => window.clearTimeout(id),
};

export interface EngineDeps {
  db: Database;
  repository: Repository;
  bus: Bus;
  notifier: Notifier;
  coordinator: Coordinator;
  clock?: Clock;
  random?: RandomInt;
  onError?: (message: string) => void;
  isVisible?: () => boolean;
}

export type Outcome = { ok: true } | { ok: false; reason: string };

const OK: Outcome = { ok: true };
const refuse = (reason: string): Outcome => ({ ok: false, reason });

const PERMISSION_REASON: Record<Exclude<PermissionState, 'granted'>, string> = {
  denied: 'As notificações estão bloqueadas nas permissões do navegador.',
  default: 'As notificações ainda não foram autorizadas.',
  unsupported: 'Este navegador não oferece notificações do sistema.',
};

const REASON = {
  closed: 'O aplicativo foi fechado ou recarregado durante a execução.',
  suspended: 'O sistema suspendeu o aplicativo e os disparos deste período não foram feitos.',
  missedStart: 'O aplicativo não estava ativo no horário programado.',
  unconfirmed: 'O aplicativo foi fechado antes de a API confirmar o disparo.',
  repeated: `${MAX_CONSECUTIVE_FAILURES} falhas seguidas. Última: `,
} as const;

/** Reconfere pelo menos a cada 30 s, para notar cedo mudanças de relógio ou suspensão. */
const MAX_TIMER = 30_000;
const CLOCK_TOLERANCE = 1_000;
/** Maior que a soma dos tempos limite de `SystemNotifier.show`: antes disso o disparo ainda pode dar certo. */
const ORPHAN_AGE = 30_000;

/**
 * Motor de disparos. Todo o estado vive no IndexedDB e cada disparo passa por duas transações:
 *
 *  1. reservar: incrementa `attempted`, agenda o próximo e grava o registro "pending";
 *  2. concluir: grava "sent" ou "failed" depois da resposta da API.
 *
 * Como a reserva acontece antes da notificação, nenhuma aba consegue emitir a mesma
 * posição duas vezes, e uma queda entre as etapas deixa rastro em vez de um sucesso inventado.
 */
export class Engine {
  private readonly db: Database;
  private readonly repository: Repository;
  private readonly bus: Bus;
  private readonly notifier: Notifier;
  private readonly clock: Clock;
  private readonly random: RandomInt;
  private readonly onError: (message: string) => void;
  private timer: number | null = null;
  private orphanTimer: number | null = null;
  private readonly isVisible: () => boolean;
  private leader = false;
  /** Outra aba lidera. Enquanto esta estiver visível, ela também dispara. */
  private follower = false;
  private disposed = false;
  private ticking: Promise<void> | null = null;
  private tickAgain = false;
  private lastManualAt = -Infinity;
  private readonly cleanup: (() => void)[] = [];

  constructor(deps: EngineDeps) {
    this.db = deps.db;
    this.repository = deps.repository;
    this.bus = deps.bus;
    this.notifier = deps.notifier;
    this.clock = deps.clock ?? systemClock;
    this.random = deps.random ?? secureRandomInt;
    this.onError = deps.onError ?? (() => {});
    this.isVisible = deps.isVisible ?? (() => document.visibilityState === 'visible');
    this.cleanup.push(
      this.bus.subscribe((topic) => {
        if (topic === 'run') void this.tick();
      }),
      deps.coordinator.acquire(
        (fresh) => void this.lead(fresh),
        () => {
          this.follower = true;
          void this.tick();
        },
      ),
    );
  }

  dispose(): void {
    this.disposed = true;
    this.leader = false;
    this.follower = false;
    for (const clean of this.cleanup) clean();
    this.stopTimer();
    if (this.orphanTimer !== null) this.clock.clearTimeout(this.orphanTimer);
  }

  get isLeader(): boolean {
    return this.leader;
  }

  /**
   * O navegador atrasa ou congela abas ocultas, e a líder pode ser uma aba esquecida. Por isso a
   * aba visível também dispara; a reserva transacional garante que cada posição saia uma única vez.
   */
  private get active(): boolean {
    return this.leader || (this.follower && this.isVisible());
  }

  /** Grava uma nova execução com uma cópia da configuração. Ela fica "Aguardando". */
  async create(config: RunConfig): Promise<Outcome> {
    const now = this.clock.now();
    const error = Object.values(validateProgram(config, now))[0];
    if (error) return refuse(error);
    if (config.startAt !== null) {
      const blocked = this.permissionProblem();
      if (blocked) return refuse(blocked);
    }
    return this.guard(async () => {
      const tx = this.db.transaction('runs', 'readwrite');
      // Só a mais recente pode estar aberta; ler todas carregaria até 100 ícones à toa.
      let latest: Run | null = null;
      let cursor = await tx.store.index('createdAt').openCursor(null, 'prev');
      while (cursor && !latest) {
        latest = parseRun(cursor.value);
        cursor = await cursor.continue();
      }
      const open = latest !== null && isOpen(latest.status);
      // A mais recente é sempre a maior data, mesmo que o relógio do aparelho tenha voltado.
      const createdAt = Math.max(now, (latest?.createdAt ?? 0) + 1);
      if (!open) await tx.store.put(createRun(newId(), structuredClone(config), createdAt));
      await tx.done;
      if (open) return refuse('Já existe uma execução em aberto. Conclua ou cancele antes de criar outra.');
      this.bus.emit('run');
      return OK;
    });
  }

  async start(runId: string): Promise<Outcome> {
    const blocked = this.permissionProblem();
    return blocked ? refuse(blocked) : this.act(runId, 'start');
  }

  async resume(runId: string): Promise<Outcome> {
    const blocked = this.permissionProblem();
    return blocked ? refuse(blocked) : this.act(runId, 'resume');
  }

  pause = (runId: string): Promise<Outcome> => this.act(runId, 'pause');
  cancel = (runId: string): Promise<Outcome> => this.act(runId, 'cancel');

  /** Um disparo da execução em modo manual, acionado pelo usuário. */
  async fireManual(runId: string): Promise<Outcome> {
    const blocked = this.permissionProblem() ?? this.cooldown();
    if (blocked) return refuse(blocked);
    return this.guard(async () => this.dispatch(runId, true));
  }

  /** Notificação avulsa: vai para o histórico, mas não conta para nenhuma execução. */
  async sendTest(config: RunConfig): Promise<Outcome> {
    const error = Object.values(validateProgram({ ...config, startAt: null }, this.clock.now()))[0];
    if (error) return refuse(error);
    const blocked = this.permissionProblem() ?? this.cooldown();
    if (blocked) return refuse(blocked);
    return this.guard(async () => {
      const tx = this.db.transaction(['history', 'codes'], 'readwrite');
      const code = await this.reserveCode(tx.objectStore('codes'), config.order);
      const record = this.compose(config, 0, code, null);
      await tx.objectStore('history').add(record);
      await tx.done;
      return this.emit(record, config);
    });
  }

  /** Reavalia o estado. Chamado por temporizador, mudanças no banco e volta ao primeiro plano. */
  tick(): Promise<void> {
    if (!this.active) return Promise.resolve();
    if (this.ticking) {
      this.tickAgain = true;
      return this.ticking;
    }
    this.ticking = this.loop();
    return this.ticking;
  }

  private async loop(): Promise<void> {
    try {
      do {
        this.tickAgain = false;
        await this.step();
      } while (this.shouldRepeat());
    } catch (error) {
      // Uma falha passageira de gravação não pode parar o motor para sempre.
      this.stopTimer();
      if (this.active) this.timer = this.clock.setTimeout(() => void this.tick(), MAX_TIMER);
      this.onError(describeStorageError(error));
    }
    // Sem `await` entre a última checagem e aqui, nenhum pedido de tick se perde.
    this.ticking = null;
  }

  /** Um pedido de tick pode ter chegado durante o passo anterior. */
  private shouldRepeat(): boolean {
    return this.tickAgain && this.active;
  }

  private async step(): Promise<void> {
    this.stopTimer();
    const run = await this.repository.latestRun();
    if (!this.active || !run) return;
    if (run.succeeded + run.failed < run.attempted) this.watchOrphans();
    if (run.nextAt === null) return;
    if (run.status !== 'running' && run.status !== 'waiting') return;

    const wait = run.nextAt - this.clock.now();
    if (run.status === 'running' && wait > maxInterval(run.config.interval) + CLOCK_TOLERANCE) {
      await this.rebase(run.id, run.nextAt);
      return;
    }
    if (wait > 0) {
      this.timer = this.clock.setTimeout(() => void this.tick(), Math.min(wait, MAX_TIMER));
      return;
    }
    if (-wait > SUSPENSION_THRESHOLD) {
      const reason = run.status === 'waiting' ? REASON.missedStart : REASON.suspended;
      await this.apply(run.id, 'interrupt', reason, run.nextAt);
      return;
    }
    const blocked = this.permissionProblem();
    if (blocked) {
      await this.apply(run.id, 'fail', blocked, run.nextAt);
      return;
    }
    if (run.status === 'waiting') await this.apply(run.id, 'start', null, run.nextAt);
    else await this.dispatch(run.id, false);
    this.tickAgain = true;
  }

  /** O relógio do aparelho voltou no tempo: refaz o próximo horário a partir de agora. */
  private async rebase(runId: string, expected: number): Promise<void> {
    const tx = this.db.transaction('runs', 'readwrite');
    const run = parseRun(await tx.store.get(runId));
    if (run?.status === 'running' && run.nextAt === expected) {
      await tx.store.put({ ...run, nextAt: this.clock.now() + maxInterval(run.config.interval) });
    }
    await tx.done;
    this.tickAgain = true;
    this.bus.emit('run');
  }

  private async lead(fresh: boolean): Promise<void> {
    try {
      const run = await this.repository.latestRun();
      if (fresh && run?.status === 'running' && run.config.interval.mode !== 'manual') {
        await this.apply(run.id, 'interrupt', REASON.closed);
      }
    } catch (error) {
      this.onError(describeStorageError(error));
    }
    if (this.disposed) return;
    this.follower = false;
    // Só agora: antes disto, um tick poderia continuar a execução que acabou de ser interrompida.
    this.leader = true;
    await this.settleOrphans().catch((error: unknown) => this.onError(describeStorageError(error)));
    await this.tick();
  }

  /** Resolve registros que ficaram "pending" porque o app fechou no meio de um disparo. */
  private async settleOrphans(): Promise<void> {
    const pending = (await this.db.getAllFromIndex('history', 'status', 'pending'))
      .map(parseHistory)
      .filter((record) => record !== null);
    let recent = false;
    for (const record of pending) {
      if (Math.abs(this.clock.now() - record.at) < ORPHAN_AGE) {
        // Pode ser um disparo em andamento em outra aba; confere de novo depois.
        recent = true;
        continue;
      }
      const shown = await this.notifier.isShown(record.id).catch(() => false);
      await this.settle(record, shown ? null : REASON.unconfirmed);
    }
    if (recent) this.watchOrphans();
  }

  /** Uma aba pode fechar entre a reserva e a resposta: alguém precisa concluir o registro dela. */
  private watchOrphans(): void {
    if (this.orphanTimer !== null || this.disposed) return;
    this.orphanTimer = this.clock.setTimeout(() => {
      this.orphanTimer = null;
      this.settleOrphans().catch((error: unknown) => this.onError(describeStorageError(error)));
    }, ORPHAN_AGE);
  }

  private act(runId: string, action: RunAction): Promise<Outcome> {
    return this.guard(async () =>
      (await this.apply(runId, action)) ? OK : refuse('Esta ação não está disponível no estado atual.'),
    );
  }

  /** `expected` descarta a decisão se outra aba já mudou o próximo horário depois da leitura. */
  private async apply(
    runId: string,
    action: RunAction,
    reason: string | null = null,
    expected?: number,
  ): Promise<boolean> {
    const tx = this.db.transaction('runs', 'readwrite');
    const stored = parseRun(await tx.store.get(runId));
    const run = expected === undefined || stored?.nextAt === expected ? stored : null;
    const delay = run && action === 'start' ? firstDelay(run.config.interval, run.config.firstShot, this.random) : 0;
    const next = run && transition(run, action, this.clock.now(), reason, delay);
    if (next) await tx.store.put(next);
    await tx.done;
    if (next) this.bus.emit('run');
    return Boolean(next);
  }

  private async dispatch(runId: string, manual: boolean): Promise<Outcome> {
    const now = this.clock.now();
    const tx = this.db.transaction(['runs', 'history', 'codes'], 'readwrite');
    const runs = tx.objectStore('runs');
    const run = parseRun(await runs.get(runId));
    const due = manual ? run?.config.interval.mode === 'manual' : run?.nextAt != null && run.nextAt <= now;
    if (run?.status !== 'running' || !due) {
      await tx.done;
      return refuse('A execução não está pronta para disparar.');
    }
    if (run.attempted >= run.config.quantity) {
      const done = transition(run, 'complete', now);
      if (done) await runs.put(done);
      await tx.done;
      this.bus.emit('run');
      return refuse('Todos os disparos desta execução já foram feitos.');
    }

    const code = await this.reserveCode(tx.objectStore('codes'), run.config.order);
    const record = this.compose(run.config, run.attempted, code, run.id);
    // `add` falha se a posição já existir: última barreira contra duplicidade.
    await tx.objectStore('history').add(record);
    const attempted = run.attempted + 1;
    const gap = pickInterval(run.config.interval, this.random);
    const nextAt = gap === null || attempted >= run.config.quantity ? null : now + gap;
    await runs.put({ ...run, attempted, nextAt });
    await tx.done;
    this.bus.emit('run');
    return this.emit(record, run.config);
  }

  private async emit(record: HistoryRecord, config: RunConfig): Promise<Outcome> {
    let failure: string | null = null;
    try {
      await this.notifier.show({
        title: record.title,
        body: record.message,
        tag: record.id,
        icon: config.platform.icon,
        alerts: config.alerts,
        at: record.at,
      });
    } catch (error) {
      failure = this.permissionProblem() ?? (error instanceof Error ? error.message : 'Falha desconhecida.');
    }
    await this.settle(record, failure);
    return failure === null ? OK : refuse(failure);
  }

  private async settle(record: HistoryRecord, failure: string | null): Promise<void> {
    const now = this.clock.now();
    const tx = this.db.transaction(['runs', 'history', 'kv'], 'readwrite');
    const history = tx.objectStore('history');
    const stored = await history.get(record.id);
    const already = stored !== undefined && stored.status !== 'pending';
    // O usuário pode ter apagado o registro no meio do disparo; os contadores seguem corretos.
    if (stored && !already) {
      await history.put({ ...stored, status: failure === null ? 'sent' : 'failed', reason: failure });
    }
    const runs = tx.objectStore('runs');
    const run = record.runId && !already ? parseRun(await runs.get(record.runId)) : null;
    if (run) {
      let next: Run = {
        ...run,
        succeeded: run.succeeded + (failure === null ? 1 : 0),
        failed: run.failed + (failure === null ? 0 : 1),
        consecutiveFailures: failure === null ? 0 : run.consecutiveFailures + 1,
        valueCents: run.valueCents + (failure === null ? record.valueCents : 0),
      };
      if (next.attempted >= next.config.quantity) {
        next = transition(next, 'complete', now) ?? next;
      } else if (failure !== null && can(next.status, 'fail')) {
        const blocked = this.permissionProblem();
        if (blocked) next = transition(next, 'fail', now, blocked) ?? next;
        else if (next.consecutiveFailures >= MAX_CONSECUTIVE_FAILURES) {
          next = transition(next, 'fail', now, REASON.repeated + failure) ?? next;
        }
      }
      await runs.put(next);
    }
    const limit = parseSettings(await tx.objectStore('kv').get('settings'))?.historyLimit ?? 1000;
    await tx.done;
    await this.repository.prune(limit);
    this.bus.emit('history');
    if (run) this.bus.emit('run');
  }

  private compose(config: RunConfig, seq: number, orderCode: string, runId: string | null): HistoryRecord {
    const kind = pickKind(config, seq, this.random);
    const event = pickEvent(config, kind, seq, this.random);
    const valueCents = pickValue(config.value, seq, this.random);
    const { platform, customMessage } = config;
    const content = renderMessage({ platform, event, kind, valueCents, orderCode, customMessage });
    return {
      id: runId ? `${runId}:${seq}` : `test:${newId()}`,
      runId,
      seq,
      platformId: platform.id,
      platformName: platform.name,
      platformColor: platform.color,
      kind,
      event,
      valueCents,
      orderCode,
      title: content.title,
      message: content.body,
      at: this.clock.now(),
      status: 'pending',
      reason: null,
    };
  }

  private async reserveCode(
    store: { getKey(code: string): Promise<string | undefined>; add(value: { code: string }): Promise<string> },
    config: OrderCodeConfig,
  ): Promise<string> {
    // Se o espaço de um tamanho curto estiver saturado, alonga em vez de repetir.
    for (let attempt = 0; attempt < 60; attempt++) {
      const length = config.length + Math.floor(attempt / 10);
      const code = generateOrderCode({ ...config, length }, this.clock.now(), this.random);
      if ((await store.getKey(code)) === undefined) {
        await store.add({ code });
        return code;
      }
    }
    throw new Error('Não foi possível gerar um código de pedido exclusivo.');
  }

  private permissionProblem(): string | null {
    const state = this.notifier.permission();
    return state === 'granted' ? null : PERMISSION_REASON[state];
  }

  private cooldown(): string | null {
    const now = this.clock.now();
    // Em módulo: se o relógio voltar, o botão não fica bloqueado até ele alcançar a hora antiga.
    if (Math.abs(now - this.lastManualAt) < LIMITS.manualCooldown) return 'Aguarde um instante entre os disparos.';
    this.lastManualAt = now;
    return null;
  }

  private stopTimer(): void {
    if (this.timer !== null) this.clock.clearTimeout(this.timer);
    this.timer = null;
  }

  private async guard(task: () => Promise<Outcome>): Promise<Outcome> {
    try {
      return await task();
    } catch (error) {
      return refuse(describeStorageError(error));
    }
  }
}
