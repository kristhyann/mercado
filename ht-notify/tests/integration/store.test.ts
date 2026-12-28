import { afterEach, describe, expect, it } from 'vitest';
import { newPlatform } from '../../src/domain/defaults';
import { AppStore, ToastStore } from '../../src/state/store';
import { freshName, makeTab, settle } from '../helpers';

const cleanups: (() => void)[] = [];
afterEach(() => {
  for (const clean of cleanups.splice(0)) clean();
});

async function makeStore() {
  const tab = await makeTab({ name: freshName() });
  cleanups.push(tab.close);
  const config = await tab.repository.loadConfig();
  const store = new AppStore(
    { ...config, run: null, permission: 'granted' },
    tab.repository,
    tab.engine,
    tab.bus,
    new ToastStore(),
    tab.notifier,
  );
  return { ...tab, store };
}

describe('estado da interface', () => {
  it('edições rápidas nunca voltam a um valor antigo', async () => {
    const { store } = await makeStore();
    const seen: number[] = [];
    store.subscribe(() => seen.push(store.get().settings.historyLimit));
    void store.updateSettings({ historyLimit: 500 });
    await Promise.resolve();
    for (let i = 0; i < 4; i++) await new Promise((resolve) => setImmediate(resolve));
    void store.updateSettings({ historyLimit: 5000 });
    await settle();
    expect(seen.slice(seen.indexOf(5000)).every((limit) => limit === 5000)).toBe(true);
    expect(store.get().settings.historyLimit).toBe(5000);
  });

  it('um valor ainda inválido continua no campo quando outra coisa é salva', async () => {
    const { store } = await makeStore();
    store.updateProgram({ quantity: Number.NaN });
    await store.flushProgram();
    await store.updateSettings({ theme: 'dark' });
    await settle();
    expect(store.get().program.quantity).toBeNaN();
  });

  it('salvar sozinho não apaga o espaço de quem ainda está digitando', async () => {
    const { store } = await makeStore();
    store.updateProgram({ customMessage: 'Nova ' });
    await store.flushProgram();
    await settle();
    expect(store.get().program.customMessage).toBe('Nova ');
  });

  it('uma data apagada não vira início imediato em silêncio', async () => {
    const { store } = await makeStore();
    store.updateProgram({ startAt: Number.NaN });
    await store.flushProgram();
    await settle();
    expect(store.get().program.startAt).toBeNaN();
  });

  it('duplicar não parte um emoji no fim do nome', async () => {
    const { store } = await makeStore();
    await store.duplicatePlatform({ ...store.activePlatform, name: `${'a'.repeat(31)}😀` });
    await settle();
    expect(store.get().platforms.at(-1)?.name).not.toMatch(/\p{Surrogate}/u);
  });

  it('trocar de plataforma mantém os eventos compatíveis', async () => {
    const { store } = await makeStore();
    await store.savePlatform({ ...newPlatform('p2', 2), name: 'B', defaultKind: 'commission' });
    await settle();
    store.updateProgram({ events: ['card_approved', 'sale_approved'] });
    await store.selectPlatform('p2');
    expect(store.get().program).toMatchObject({ kindMode: 'commission', events: ['card_approved'] });
  });

  it('editar os padrões da plataforma não apaga uma programação personalizada', async () => {
    const { store } = await makeStore();
    const value = { mode: 'random', minCents: 100, maxCents: 900 } as const;
    store.updateProgram({ value });
    await store.flushProgram();
    await store.savePlatform({ ...store.activePlatform, defaultValueCents: 5000 });
    await settle();
    expect(store.get().program.value).toEqual(value);
  });

  it('editar os padrões atualiza uma programação que ainda os usa', async () => {
    const { store } = await makeStore();
    await store.savePlatform({ ...store.activePlatform, defaultValueCents: 5000 });
    await settle();
    expect(store.get().program.value).toEqual({ mode: 'fixed', cents: 5000 });
  });
});
