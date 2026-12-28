import { defaultSettings, newPlatform, newProgram } from '../domain/defaults';
import type { BackupData } from '../domain/backup';
import { LIMITS } from '../domain/limits';
import { parseHistory, parsePlatform, parseProgram, parseRun, parseSettings } from '../domain/parse';
import { newId } from '../domain/random';
import { isOpen } from '../domain/runMachine';
import type { HistoryRecord, Platform, Program, Run, Settings } from '../domain/types';
import type { Bus } from './bus';
import type { Database } from './db';

export interface AppConfig {
  settings: Settings;
  platforms: Platform[];
  program: Program;
}

const defined = <T>(value: T | null): value is T => value !== null;

export class Repository {
  constructor(
    private readonly db: Database,
    private readonly bus: Bus,
  ) {}

  /**
   * Lê a configuração e repara o que estiver ausente ou corrompido. Só abre transação de escrita se
   * houver reparo: ela esperaria qualquer outra aba, e uma aba congelada travaria a abertura do app.
   */
  async loadConfig(): Promise<AppConfig> {
    const config = (await this.readConfig(false)) ?? (await this.readConfig(true));
    if (!config) throw new Error('Não foi possível ler os dados locais.');
    return config;
  }

  /** Devolve null se for preciso reparar e `repair` for falso. */
  private async readConfig(repair: boolean): Promise<AppConfig | null> {
    const tx = this.db.transaction(['platforms', 'kv'], repair ? 'readwrite' : 'readonly');
    const kv = tx.objectStore('kv');
    const store = tx.objectStore('platforms');
    const platforms = (await store.getAll())
      .map(parsePlatform)
      .filter(defined)
      .sort((a, b) => a.createdAt - b.createdAt);
    let first = platforms[0];
    if (!first) {
      if (!repair) return null;
      first = newPlatform(newId(), Date.now());
      platforms.push(first);
      await store.put?.(first);
    }
    let settings = parseSettings(await kv.get('settings'));
    if (!settings || !platforms.some((item) => item.id === settings?.activePlatformId)) {
      if (!repair) return null;
      settings = { ...(settings ?? defaultSettings(first.id)), activePlatformId: first.id };
      await kv.put?.(settings, 'settings');
    }
    const activeId = settings.activePlatformId;
    const active = platforms.find((item) => item.id === activeId) ?? first;
    const stored = parseProgram(await kv.get('program'));
    const program =
      stored && platforms.some((item) => item.id === stored.platformId) ? stored : newProgram(active, settings);
    if (program.startAt !== null && program.startAt <= Date.now()) program.startAt = null;
    await tx.done;
    return { settings, platforms, program };
  }

  async saveSettings(settings: Settings): Promise<void> {
    await this.db.put('kv', settings, 'settings');
    this.bus.emit('config');
  }

  async saveProgram(program: Program): Promise<void> {
    await this.db.put('kv', program, 'program');
    this.bus.emit('config');
  }

  async savePlatform(platform: Platform): Promise<void> {
    const tx = this.db.transaction('platforms', 'readwrite');
    const exists = (await tx.store.getKey(platform.id)) !== undefined;
    if (!exists && (await tx.store.count()) >= LIMITS.platforms) {
      await tx.done;
      throw new Error(`O limite é de ${LIMITS.platforms} plataformas.`);
    }
    await tx.store.put(platform);
    await tx.done;
    this.bus.emit('config');
  }

  async deletePlatform(id: string): Promise<void> {
    const tx = this.db.transaction('platforms', 'readwrite');
    const count = await tx.store.count();
    if (count > 1) await tx.store.delete(id);
    await tx.done;
    if (count <= 1) throw new Error('É preciso manter pelo menos uma plataforma.');
    this.bus.emit('config');
  }

  /** Substitui toda a configuração de uma vez: ou o backup inteiro entra, ou nada muda. */
  async replaceConfig(data: BackupData): Promise<void> {
    const tx = this.db.transaction(['platforms', 'kv'], 'readwrite');
    const kv = tx.objectStore('kv');
    const store = tx.objectStore('platforms');
    await Promise.all([
      store.clear(),
      ...data.platforms.map((platform) => store.put(platform)),
      kv.put(data.settings, 'settings'),
      data.program ? kv.put(data.program, 'program') : kv.delete('program'),
      tx.done,
    ]);
    this.bus.emit('config');
  }

  async resetConfig(): Promise<void> {
    const platform = newPlatform(newId(), Date.now());
    await this.replaceConfig({ settings: defaultSettings(platform.id), platforms: [platform], program: null });
  }

  async latestRun(): Promise<Run | null> {
    let cursor = await this.db.transaction('runs').store.index('createdAt').openCursor(null, 'prev');
    while (cursor) {
      const run = parseRun(cursor.value);
      if (run) return run;
      cursor = await cursor.continue();
    }
    return null;
  }

  async getRun(id: string): Promise<Run | null> {
    return parseRun(await this.db.get('runs', id));
  }

  /** Mais recentes primeiro; registros corrompidos são ignorados. */
  async history(): Promise<HistoryRecord[]> {
    const records = await this.db.getAllFromIndex('history', 'at');
    return records.map(parseHistory).filter(defined).reverse();
  }

  async deleteHistory(ids: readonly string[]): Promise<void> {
    const tx = this.db.transaction('history', 'readwrite');
    await Promise.all([...ids.map((id) => tx.store.delete(id)), tx.done]);
    this.bus.emit('history');
  }

  async clearHistory(): Promise<void> {
    const tx = this.db.transaction(['history', 'runs'], 'readwrite');
    const runs = tx.objectStore('runs');
    await tx.objectStore('history').clear();
    // Uma execução em aberto continua valendo mesmo com o histórico limpo.
    for (const raw of await runs.getAll()) {
      const run = parseRun(raw);
      if (!run || !isOpen(run.status)) await runs.delete(raw.id);
    }
    await tx.done;
    this.bus.emit('history');
    this.bus.emit('run');
  }

  async prune(historyLimit: number): Promise<void> {
    const tx = this.db.transaction(['history', 'runs'], 'readwrite');
    const history = tx.objectStore('history');
    let excess = (await history.count()) - historyLimit;
    let oldest = excess > 0 ? await history.index('at').openCursor() : null;
    while (oldest && excess-- > 0) {
      await oldest.delete();
      oldest = await oldest.continue();
    }
    const runs = tx.objectStore('runs');
    let extraRuns = (await runs.count()) - LIMITS.runsKept;
    let oldestRun = extraRuns > 0 ? await runs.index('createdAt').openCursor() : null;
    while (oldestRun && extraRuns-- > 0) {
      await oldestRun.delete();
      oldestRun = await oldestRun.continue();
    }
    await tx.done;
  }
}
