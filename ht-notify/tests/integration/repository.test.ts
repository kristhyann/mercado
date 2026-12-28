import { afterEach, describe, expect, it } from 'vitest';
import { newPlatform } from '../../src/domain/defaults';
import { freshName, makeConfig, makeTab, settle } from '../helpers';

type Tab = Awaited<ReturnType<typeof makeTab>>;
const open: Tab[] = [];
const tab = async (name = freshName()) => {
  const created = await makeTab({ name });
  open.push(created);
  return created;
};
afterEach(() => {
  for (const item of open.splice(0)) item.close();
});

describe('configuração persistente', () => {
  it('cria o padrão no primeiro acesso e o mantém ao reabrir', async () => {
    const name = freshName();
    const first = await tab(name);
    const config = await first.repository.loadConfig();
    await first.repository.saveSettings({ ...config.settings, theme: 'dark' });
    first.close();
    const again = await (await tab(name)).repository.loadConfig();
    expect(again.settings.theme).toBe('dark');
    expect(again.platforms).toEqual(config.platforms);
  });

  it('cadastra, edita e exclui plataformas; a última é protegida', async () => {
    const { repository } = await tab();
    const [first] = (await repository.loadConfig()).platforms;
    const other = { ...newPlatform('p2', Date.now() + 1), name: 'Loja B' };
    await repository.savePlatform(other);
    await repository.savePlatform({ ...other, name: 'Loja C', icon: 'data:image/png;base64,AAAA' });
    const { platforms } = await repository.loadConfig();
    expect(platforms.map((item) => item.name)).toEqual(['Minha Plataforma', 'Loja C']);
    expect(platforms[1]!.icon).toBe('data:image/png;base64,AAAA');
    await repository.deletePlatform(first!.id);
    const after = await repository.loadConfig();
    expect(after.settings.activePlatformId).toBe('p2');
    expect(after.program.platformId).toBe('p2');
    await expect(repository.deletePlatform('p2')).rejects.toThrow('pelo menos uma');
  });

  it('repara dados corrompidos em vez de quebrar', async () => {
    const { db, repository } = await tab();
    await db.put('kv', { theme: 9 } as never, 'settings');
    await db.put('kv', 'lixo' as never, 'program');
    await db.put('platforms', { id: 'x', name: 42 } as never);
    await db.put('history', { id: 'h', at: 1 } as never);
    await db.put('runs', { id: 'r', createdAt: 9e15 } as never);
    const config = await repository.loadConfig();
    expect(config.platforms).toHaveLength(1);
    expect(config.program.platformId).toBe(config.settings.activePlatformId);
    expect(await repository.history()).toEqual([]);
    expect(await repository.latestRun()).toBeNull();
  });

  it('importação substitui tudo de uma vez', async () => {
    const { repository } = await tab();
    const { settings } = await repository.loadConfig();
    const platform = { ...newPlatform('novo', 1), name: 'Importada' };
    await repository.replaceConfig({ settings: { ...settings, activePlatformId: 'novo' }, platforms: [platform], program: null });
    expect((await repository.loadConfig()).platforms).toEqual([platform]);
  });
});

describe('histórico persistente', () => {
  it('respeita o limite e exclui registros', async () => {
    const t = await tab();
    await t.launch({ quantity: 6 });
    await t.clock.advance(600_000);
    await t.repository.prune(4);
    const records = await t.repository.history();
    expect(records.map((item) => item.seq)).toEqual([5, 4, 3, 2]);
    await t.repository.deleteHistory([records[0]!.id]);
    expect(await t.repository.history()).toHaveLength(3);
  });

  it('limpar mantém a execução aberta e os códigos já usados', async () => {
    const t = await tab();
    await t.launch({ quantity: 3 });
    await t.repository.clearHistory();
    expect(await t.repository.history()).toHaveLength(0);
    expect(await t.db.count('codes')).toBe(1);
    await settle();
    await t.clock.advance(600_000);
    expect(await t.run()).toMatchObject({ status: 'completed', succeeded: 3 });
  });

  it('códigos em colisão são sorteados de novo', async () => {
    const t = await tab();
    const config = makeConfig({ quantity: 1 });
    await t.engine.sendTest(config);
    const { orderCode } = (await t.repository.history())[0]!;
    // Força o mesmo sorteio: as primeiras tentativas colidem e o código precisa mudar.
    const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
    const repeated = Array.from(orderCode.slice(-7), (char) => alphabet.indexOf(char));
    let calls = 0;
    Object.assign(t.engine, { random: (max: number) => repeated[calls++] ?? (calls * 7) % max });
    await t.clock.advance(5_000);
    expect((await t.engine.sendTest(config)).ok).toBe(true);
    const codes = (await t.repository.history()).map((item) => item.orderCode);
    expect(new Set(codes).size).toBe(2);
  });
});
