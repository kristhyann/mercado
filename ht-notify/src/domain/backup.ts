import { LIMITS } from './limits';
import { parsePlatform, parseProgram, parseSettings } from './parse';
import type { Platform, Program, Settings } from './types';

export const DEMO_NOTICE =
  'Registros simulados pelo HT Notify. Não representam vendas, comissões nem transações financeiras reais.';

export interface BackupData {
  settings: Settings;
  platforms: Platform[];
  program: Program | null;
}

export type BackupResult = { ok: true; data: BackupData; skipped: number } | { ok: false; error: string };

export const serializeBackup = (data: BackupData, now: number): string =>
  JSON.stringify(
    { app: 'ht-notify', schema: 1, notice: DEMO_NOTICE, exportedAt: new Date(now).toISOString(), ...data },
    null,
    2,
  );

export function parseBackup(text: string): BackupResult {
  if (text.length > LIMITS.backupBytes) return { ok: false, error: 'O arquivo é grande demais.' };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: 'O arquivo não é um JSON válido.' };
  }
  if (typeof raw !== 'object' || raw === null || !('app' in raw) || raw.app !== 'ht-notify') {
    return { ok: false, error: 'Este arquivo não é um backup do HT Notify.' };
  }
  const file = raw as Record<string, unknown>;
  if (file['schema'] !== 1) return { ok: false, error: 'Este backup é de uma versão não compatível do app.' };

  const list = Array.isArray(file['platforms']) ? file['platforms'] : [];
  const platforms = new Map<string, Platform>();
  for (const item of list.slice(0, LIMITS.platforms)) {
    const platform = parsePlatform(item);
    if (platform) platforms.set(platform.id, platform);
  }
  const first = platforms.values().next().value;
  const settings = parseSettings(file['settings']);
  if (!first) return { ok: false, error: 'O backup não contém nenhuma plataforma válida.' };
  if (!settings) return { ok: false, error: 'As configurações do backup estão corrompidas.' };
  if (!platforms.has(settings.activePlatformId)) settings.activePlatformId = first.id;

  const program = parseProgram(file['program']);
  return {
    ok: true,
    skipped: list.length - platforms.size,
    data: {
      settings,
      platforms: [...platforms.values()],
      program: program && platforms.has(program.platformId) ? { ...program, startAt: null } : null,
    },
  };
}
