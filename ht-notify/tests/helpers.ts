import { setImmediate } from 'node:timers/promises';
import { Bus } from '../src/data/bus';
import { openDatabase } from '../src/data/db';
import { Repository } from '../src/data/repository';
import { defaultSettings, newPlatform, newProgram } from '../src/domain/defaults';
import type { RunConfig } from '../src/domain/types';
import type { Coordinator } from '../src/engine/coordinator';
import { type Clock, Engine } from '../src/engine/engine';
import type { NotificationRequest, Notifier, PermissionState } from '../src/engine/notifier';

/** Relógio manual: o tempo só anda quando o teste manda. */
export class FakeClock implements Clock {
  time = new Date(2026, 11, 28, 12, 0, 0).getTime();
  private nextId = 1;
  readonly timers = new Map<number, { at: number; callback: () => void }>();
  now = () => this.time;
  setTimeout = (callback: () => void, ms: number) => {
    this.timers.set(this.nextId, { at: this.time + ms, callback });
    return this.nextId++;
  };
  clearTimeout = (id: number) => void this.timers.delete(id);

  /** Avança disparando os temporizadores na ordem e esperando o motor terminar cada um. */
  async advance(ms: number): Promise<void> {
    await settle();
    const end = this.time + ms;
    for (;;) {
      const due = [...this.timers].filter(([, timer]) => timer.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
      if (!due) break;
      this.time = Math.max(this.time, due[1].at);
      this.timers.delete(due[0]);
      due[1].callback();
      await settle();
    }
    this.time = end;
  }

  /** O sistema congelou a página: o tempo passa e nada roda até voltar. */
  async freeze(ms: number): Promise<void> {
    this.time += ms;
    await this.advance(0);
  }
}

/** Espera as transações do fake-indexeddb, que usa setImmediate. */
export async function settle(): Promise<void> {
  for (let i = 0; i < 60; i++) await setImmediate();
}

export class FakeNotifier implements Notifier {
  state: PermissionState = 'granted';
  shown: NotificationRequest[] = [];
  failWith: Error | null = null;
  gate: Promise<void> | null = null;
  permission = () => this.state;
  requestPermission = () => Promise.resolve(this.state);
  show = async (request: NotificationRequest) => {
    if (this.gate) await this.gate;
    if (this.failWith) throw this.failWith;
    this.shown.push(request);
  };
  isShown = (tag: string) => Promise.resolve(this.shown.some((item) => item.tag === tag));
}

/** Fila de liderança com a mesma semântica dos Web Locks. */
export class FakeLocks {
  private queue: { grant: (fresh: boolean) => void }[] = [];
  coordinator(): Coordinator {
    return {
      acquire: (onLeader, onFollower) => {
        const entry = { grant: onLeader };
        this.queue.push(entry);
        if (this.queue[0] === entry) onLeader(true);
        else onFollower();
        return () => {
          const wasLeader = this.queue[0] === entry;
          this.queue = this.queue.filter((item) => item !== entry);
          if (wasLeader) this.queue[0]?.grant(false);
        };
      },
    };
  }
}

let databases = 0;
export const freshName = () => `test-${databases++}`;

export async function makeTab(options: {
  name: string;
  clock?: FakeClock;
  notifier?: FakeNotifier;
  locks?: FakeLocks;
  isVisible?: () => boolean;
}) {
  const clock = options.clock ?? new FakeClock();
  const notifier = options.notifier ?? new FakeNotifier();
  const locks = options.locks ?? new FakeLocks();
  const db = await openDatabase(options.name);
  const bus = new Bus();
  const repository = new Repository(db, bus);
  const errors: string[] = [];
  const engine = new Engine({
    db,
    repository,
    bus,
    notifier,
    clock,
    coordinator: locks.coordinator(),
    isVisible: options.isVisible ?? (() => false),
    onError: (message) => errors.push(message),
  });
  await settle();
  return {
    db, bus, repository, engine, clock, notifier, locks, errors,
    run: async () => {
      const run = await repository.latestRun();
      if (!run) throw new Error('sem execução');
      return run;
    },
    launch: async (patch: Partial<RunConfig> = {}) => {
      const created = await engine.create(makeConfig(patch));
      if (!created.ok) throw new Error(created.reason);
      const run = await repository.latestRun();
      if (!run) throw new Error('sem execução');
      if (run.config.startAt === null) await engine.start(run.id);
      await settle();
      return run.id;
    },
    close: () => {
      engine.dispose();
      bus.close();
      db.close();
    },
  };
}

export function makeConfig(patch: Partial<RunConfig> = {}): RunConfig {
  const platform = newPlatform('p1', 1);
  const settings = defaultSettings(platform.id);
  return { ...newProgram(platform, settings), platform, alerts: settings.alerts, ...patch };
}
