import type { BackupData } from '../domain/backup';
import type { Bus } from '../data/bus';
import { describeStorageError } from '../data/db';
import type { AppConfig, Repository } from '../data/repository';
import { newProgram } from '../domain/defaults';
import { withKindMode } from '../domain/events';
import { LIMITS } from '../domain/limits';
import { parseProgram } from '../domain/parse';
import { newId } from '../domain/random';
import { cleanText } from '../domain/text';
import type { Platform, Program, Run, RunConfig, Settings } from '../domain/types';
import { validateProgram } from '../domain/validation';
import type { Engine, Outcome } from '../engine/engine';
import type { Notifier, PermissionState } from '../engine/notifier';
import { Observable } from './observable';

export interface AppState extends AppConfig {
  run: Run | null;
  permission: PermissionState;
}

export interface Toast {
  id: string;
  tone: 'ok' | 'bad';
  text: string;
}

export class ToastStore extends Observable<Toast[]> {
  constructor() {
    super([]);
  }

  show = (text: string, tone: Toast['tone'] = 'ok'): void => {
    const toast = { id: newId(), tone, text };
    // Mensagem repetida substitui a anterior em vez de empilhar.
    this.set([...this.get().filter((item) => item.text !== text), toast].slice(-3));
    window.setTimeout(() => this.dismiss(toast.id), tone === 'bad' ? 7_000 : 3_500);
  };

  dismiss = (id: string): void => this.set(this.get().filter((item) => item.id !== id));
}

const SAVE_DELAY = 400;

/** Estado da interface. Persiste pelo repositório e delega disparos ao motor. */
export class AppStore extends Observable<AppState> {
  private saveTimer: number | null = null;
  /** A programação na tela ainda não foi gravada (digitando ou com valor inválido). */
  private dirty = false;
  /** Conta edições locais, para descartar leituras do banco que ficaram velhas no caminho. */
  private edits = 0;

  constructor(
    initial: AppState,
    readonly repository: Repository,
    readonly engine: Engine,
    readonly bus: Bus,
    readonly toasts: ToastStore,
    private readonly notifier: Notifier,
  ) {
    super(initial);
    bus.subscribe((topic) => {
      if (topic === 'run') void this.attempt(() => this.reloadRun());
      if (topic === 'config') void this.attempt(() => this.reloadConfig());
    });
  }

  /** Chamado ao voltar para o app: o usuário pode ter mudado a permissão fora dele. */
  refresh = (): void => {
    this.patch({ permission: this.notifier.permission() });
    void this.engine.tick();
  };

  /** Executa uma gravação e transforma falhas em aviso. Devolve se deu certo. */
  attempt = async (task: () => Promise<void>, success?: string): Promise<boolean> => {
    try {
      await task();
      if (success) this.toasts.show(success);
      return true;
    } catch (error) {
      const own = error instanceof Error && error.constructor === Error;
      this.toasts.show(own ? error.message : describeStorageError(error), 'bad');
      return false;
    }
  };

  get activePlatform(): Platform {
    return this.platform(this.get().settings.activePlatformId);
  }

  platform = (id: string): Platform => {
    const { platforms } = this.get();
    const found = platforms.find((item) => item.id === id) ?? platforms[0];
    if (!found) throw new Error('Nenhuma plataforma cadastrada.');
    return found;
  };

  // ---- Configuração -------------------------------------------------------

  updateSettings = (patch: Partial<Settings>): Promise<boolean> => {
    const settings = { ...this.get().settings, ...patch };
    this.edits++;
    this.patch({ settings });
    return this.attempt(() => this.repository.saveSettings(settings));
  };

  /** Mostra a edição na hora e grava em seguida, somente quando a programação é válida. */
  updateProgram = (patch: Partial<Program>): void => {
    this.patch({ program: { ...this.get().program, ...patch } });
    this.edits++;
    this.dirty = true;
    if (this.saveTimer !== null) window.clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => void this.flushProgram(), SAVE_DELAY);
  };

  flushProgram = async (): Promise<void> => {
    if (!this.dirty) return;
    if (this.saveTimer !== null) window.clearTimeout(this.saveTimer);
    this.saveTimer = null;
    const { program } = this.get();
    if (Object.keys(validateProgram({ ...program, startAt: null }, 0)).length > 0) return;
    const saved = await this.attempt(() => this.repository.saveProgram(program));
    if (saved && this.get().program === program) this.dirty = false;
  };

  /** Troca a plataforma ativa e aplica os padrões dela à programação. */
  selectPlatform = async (id: string): Promise<void> => {
    const platform = this.platform(id);
    await this.applyDefaults(platform);
    await this.updateSettings({ activePlatformId: platform.id });
  };

  newProgram = (): void => {
    this.updateProgram(newProgram(this.activePlatform, this.get().settings));
  };

  savePlatform = async (platform: Platform): Promise<boolean> => {
    const previous = this.get().platforms.find((item) => item.id === platform.id);
    const saved = await this.attempt(() => this.repository.savePlatform(platform), 'Plataforma salva');
    const { program } = this.get();
    // Acompanha os novos padrões só se a programação ainda usava os antigos.
    const usesDefaults =
      previous !== undefined &&
      program.platformId === platform.id &&
      program.kindMode === previous.defaultKind &&
      program.value.mode === 'fixed' &&
      program.value.cents === previous.defaultValueCents;
    if (saved && usesDefaults) await this.applyDefaults(platform);
    return saved;
  };

  duplicatePlatform = (platform: Platform): Promise<boolean> => {
    const now = Date.now();
    const name = `${cleanText(platform.name, LIMITS.platformName - 8)} (cópia)`;
    const copy = { ...platform, id: newId(), name, createdAt: now, updatedAt: now };
    return this.attempt(() => this.repository.savePlatform(copy), 'Plataforma duplicada');
  };

  deletePlatform = (id: string): Promise<boolean> =>
    this.attempt(() => this.repository.deletePlatform(id), 'Plataforma excluída');

  replaceConfig = (data: BackupData): Promise<boolean> =>
    this.attempt(() => this.discardEdits(() => this.repository.replaceConfig(data)), 'Backup importado');

  resetConfig = (): Promise<boolean> =>
    this.attempt(() => this.discardEdits(() => this.repository.resetConfig()), 'Configurações redefinidas');

  // ---- Disparos -----------------------------------------------------------

  /** Deve ser chamado a partir de um toque: o navegador exige ação do usuário. */
  requestPermission = async (): Promise<PermissionState> => {
    const permission = await this.notifier.requestPermission().catch(() => this.notifier.permission());
    this.patch({ permission: this.notifier.permission() });
    if (permission === 'granted') this.toasts.show('Notificações autorizadas');
    else if (permission === 'denied') {
      this.toasts.show('Notificações bloqueadas. Libere nas permissões do site.', 'bad');
    }
    return permission;
  };

  runConfig = (): RunConfig => {
    const { program, settings } = this.get();
    return { ...program, platform: this.platform(program.platformId), alerts: settings.alerts };
  };

  /** Cria a execução a partir da programação atual e, se não houver horário, já inicia. */
  launch = async (): Promise<boolean> => {
    if (!(await this.ensurePermission())) return false;
    await this.flushProgram();
    const config = this.runConfig();
    if (!this.report(await this.engine.create(config))) return false;
    await this.reloadRun();
    const { run } = this.get();
    if (config.startAt !== null || !run) {
      this.updateProgram({ startAt: null });
      this.toasts.show('Início programado');
      return true;
    }
    return this.report(await this.engine.start(run.id));
  };

  start = (id: string): Promise<boolean> => this.permitted(() => this.engine.start(id));
  resume = (id: string): Promise<boolean> => this.permitted(() => this.engine.resume(id));
  pause = async (id: string): Promise<boolean> => this.report(await this.engine.pause(id));
  cancel = async (id: string): Promise<boolean> => this.report(await this.engine.cancel(id), 'Execução cancelada');
  fireManual = (id: string): Promise<boolean> => this.permitted(() => this.engine.fireManual(id));
  sendTest = (): Promise<boolean> =>
    this.permitted(() => this.engine.sendTest(this.runConfig()), 'Teste aceito pelo navegador');

  // ---- Interno ------------------------------------------------------------

  private async permitted(task: () => Promise<Outcome>, success?: string): Promise<boolean> {
    return (await this.ensurePermission()) && this.report(await task(), success);
  }

  private async ensurePermission(): Promise<boolean> {
    let state = this.notifier.permission();
    if (state === 'default') state = await this.requestPermission();
    else if (state === 'denied') {
      this.toasts.show('Notificações bloqueadas. Libere nas permissões do site.', 'bad');
    } else if (state === 'unsupported') {
      this.toasts.show('Este navegador não oferece notificações do sistema.', 'bad');
    }
    this.patch({ permission: this.notifier.permission() });
    return state === 'granted';
  }

  private report(outcome: Outcome, success?: string): boolean {
    if (!outcome.ok) this.toasts.show(outcome.reason, 'bad');
    else if (success) this.toasts.show(success);
    return outcome.ok;
  }

  private async applyDefaults(platform: Platform): Promise<void> {
    this.updateProgram({
      platformId: platform.id,
      ...withKindMode(this.get().program, platform.defaultKind),
      value: { mode: 'fixed', cents: platform.defaultValueCents },
    });
    await this.flushProgram();
  }

  private async discardEdits(task: () => Promise<void>): Promise<void> {
    if (this.saveTimer !== null) window.clearTimeout(this.saveTimer);
    this.saveTimer = null;
    this.dirty = false;
    await task();
    await this.reloadConfig();
  }

  private async reloadRun(): Promise<void> {
    this.patch({ run: await this.repository.latestRun() });
  }

  private async reloadConfig(): Promise<void> {
    let config: AppConfig;
    let seen: number;
    do {
      seen = this.edits;
      config = await this.repository.loadConfig();
    } while (seen !== this.edits);
    // Não sobrescreve o que o usuário está digitando, a menos que a plataforma tenha sumido.
    const current = this.get().program;
    // Se o banco só tem a versão limpa do que já está na tela, trocar apagaria, por exemplo, o
    // espaço que acabou de ser digitado ou uma data ainda incompleta.
    const same = JSON.stringify(parseProgram(current)) === JSON.stringify(config.program);
    const keep = config.platforms.some((item) => item.id === current.platformId) && (this.dirty || same);
    this.patch(keep ? { ...config, program: current } : config);
  }

  private patch(patch: Partial<AppState>): void {
    this.set({ ...this.get(), ...patch });
  }
}
