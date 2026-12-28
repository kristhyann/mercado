import { afterEach, describe, expect, it } from 'vitest';
import { FakeClock, FakeLocks, FakeNotifier, freshName, makeConfig, makeTab, settle } from '../helpers';

type Tab = Awaited<ReturnType<typeof makeTab>>;
const open: Tab[] = [];
const tab = async (options: Partial<Parameters<typeof makeTab>[0]> = {}) => {
  const created = await makeTab({ name: freshName(), ...options });
  open.push(created);
  return created;
};
afterEach(() => {
  for (const item of open.splice(0)) item.close();
});

const every30s = { mode: 'fixed', ms: 30_000 } as const;

describe('execução', () => {
  it('50 notificações a R$ 19,90 resultam em 50 disparos distintos e R$ 995,00', async () => {
    const t = await tab();
    await t.launch({ quantity: 50, interval: every30s });
    expect(t.notifier.shown).toHaveLength(1);
    await t.clock.advance(60 * 60_000);

    expect(t.notifier.shown).toHaveLength(50);
    expect(new Set(t.notifier.shown.map((item) => item.tag)).size).toBe(50);
    expect(await t.run()).toMatchObject({
      status: 'completed', attempted: 50, succeeded: 50, failed: 0, valueCents: 99_500, nextAt: null,
    });
    const history = await t.repository.history();
    expect(history).toHaveLength(50);
    expect(new Set(history.map((item) => item.orderCode)).size).toBe(50);
    expect(history.every((item) => item.status === 'sent')).toBe(true);
    const stamps = history.map((item) => item.at).reverse();
    expect(stamps.slice(1).every((at, i) => at - stamps[i]! === 30_000)).toBe(true);
    expect(t.clock.timers.size).toBe(0);
  });

  it('50 notificações de minuto em minuto: uma por minuto, até completar', async () => {
    const t = await tab();
    await t.launch({ quantity: 50, interval: { mode: 'fixed', ms: 60_000 }, firstShot: 'delayed' });
    expect(t.notifier.shown).toHaveLength(0);
    for (let minute = 1; minute <= 50; minute++) {
      await t.clock.advance(60_000);
      expect(t.notifier.shown).toHaveLength(minute);
    }
    expect((await t.run()).status).toBe('completed');
    await t.clock.advance(3_600_000);
    expect(t.notifier.shown).toHaveLength(50);
  });

  it('pausar antes do primeiro disparo adiado preserva a espera', async () => {
    const t = await tab();
    const id = await t.launch({ quantity: 2, interval: { mode: 'fixed', ms: 3_600_000 }, firstShot: 'delayed' });
    await t.clock.advance(3_000_000);
    await t.engine.pause(id);
    await settle();
    await t.clock.advance(7_200_000);
    await t.engine.resume(id);
    await t.clock.advance(599_000);
    expect(t.notifier.shown).toHaveLength(0);
    await t.clock.advance(1_000);
    expect(t.notifier.shown).toHaveLength(1);
  });

  it('intervalo aleatório fica entre o mínimo e o máximo, inclusive antes do primeiro', async () => {
    const t = await tab();
    const began = t.clock.now();
    await t.launch({
      quantity: 20,
      interval: { mode: 'random', minMs: 10_000, maxMs: 20_000 },
      firstShot: 'delayed',
    });
    await t.clock.advance(600_000);
    const stamps = [began, ...t.notifier.shown.map((item) => item.at)];
    expect(stamps).toHaveLength(21);
    const gaps = stamps.slice(1).map((at, i) => at - stamps[i]!);
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(10_000);
    expect(Math.max(...gaps)).toBeLessThanOrEqual(20_000);
    expect(new Set(gaps).size).toBeGreaterThan(1);
  });

  it('pausar interrompe e continuar respeita o tempo que faltava', async () => {
    const t = await tab();
    const id = await t.launch({ quantity: 3, interval: every30s });
    await t.clock.advance(10_000);
    expect((await t.engine.pause(id)).ok).toBe(true);
    await settle();
    await t.clock.advance(600_000);
    expect(t.notifier.shown).toHaveLength(1);
    await t.engine.resume(id);
    await settle();
    await t.clock.advance(19_000);
    expect(t.notifier.shown).toHaveLength(1);
    await t.clock.advance(1_000);
    expect(t.notifier.shown).toHaveLength(2);
  });

  it('cancelar encerra de vez', async () => {
    const t = await tab();
    const id = await t.launch({ quantity: 5 });
    await t.engine.cancel(id);
    await settle();
    await t.clock.advance(600_000);
    expect(t.notifier.shown).toHaveLength(1);
    expect((await t.run()).status).toBe('cancelled');
    expect((await t.engine.resume(id)).ok).toBe(false);
  });

  it('cancelar durante um disparo mantém o cancelamento e contabiliza o que saiu', async () => {
    const t = await tab();
    let release = () => {};
    t.notifier.gate = new Promise((resolve) => (release = resolve));
    const id = await t.launch({ quantity: 5 });
    await t.engine.cancel(id);
    release();
    await settle();
    expect(await t.run()).toMatchObject({ status: 'cancelled', attempted: 1, succeeded: 1 });
  });

  it('guarda uma cópia da configuração', async () => {
    const t = await tab();
    const config = makeConfig({ quantity: 2 });
    await t.engine.create(config);
    config.platform.name = 'Outro nome';
    expect((await t.run()).config.platform.name).toBe('Minha Plataforma');
  });

  it('não aceita duas execuções abertas nem configuração inválida', async () => {
    const t = await tab();
    const results = await Promise.all([t.engine.create(makeConfig()), t.engine.create(makeConfig())]);
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect((await t.engine.create(makeConfig({ quantity: 0 }))).ok).toBe(false);
  });

  it('modo manual: um disparo por toque, até a quantidade', async () => {
    const t = await tab();
    const id = await t.launch({ quantity: 2, interval: { mode: 'manual' } });
    await t.clock.advance(600_000);
    expect(t.notifier.shown).toHaveLength(0);
    expect((await t.engine.fireManual(id)).ok).toBe(true);
    expect((await t.engine.fireManual(id)).ok).toBe(false);
    await t.clock.advance(2_000);
    expect((await t.engine.fireManual(id)).ok).toBe(true);
    await settle();
    expect(await t.run()).toMatchObject({ status: 'completed', succeeded: 2 });
  });

  it('horário programado inicia sozinho com o app aberto', async () => {
    const t = await tab();
    await t.launch({ quantity: 2, startAt: t.clock.now() + 600_000 });
    await t.clock.advance(599_000);
    expect((await t.run()).status).toBe('waiting');
    expect(t.notifier.shown).toHaveLength(0);
    await t.clock.advance(1_000);
    expect((await t.run()).status).toBe('running');
    expect(t.notifier.shown).toHaveLength(1);
  });

  it('teste avulso entra no histórico sem afetar a execução', async () => {
    const t = await tab();
    await t.launch({ quantity: 5 });
    expect((await t.engine.sendTest(makeConfig())).ok).toBe(true);
    expect((await t.run()).attempted).toBe(1);
    const history = await t.repository.history();
    expect(history.filter((item) => item.runId === null)).toHaveLength(1);
  });
});

describe('suspensão e recuperação', () => {
  it('atraso tolerável gera um único disparo e reagenda a partir de agora', async () => {
    const t = await tab();
    await t.launch({ quantity: 10, interval: { mode: 'fixed', ms: 10_000 } });
    await t.clock.freeze(70_000);
    expect(t.notifier.shown).toHaveLength(2);
    expect((await t.run()).nextAt).toBe(t.clock.now() + 10_000);
  });

  it('suspensão longa vira interrupção, sem inventar envios, e pode ser retomada', async () => {
    const t = await tab();
    const id = await t.launch({ quantity: 10, interval: every30s });
    await t.clock.freeze(3_600_000);
    expect(t.notifier.shown).toHaveLength(1);
    expect(await t.run()).toMatchObject({ status: 'interrupted', attempted: 1, succeeded: 1 });
    await t.engine.resume(id);
    await settle();
    expect(t.notifier.shown).toHaveLength(2);
    await t.clock.advance(3_600_000);
    expect(t.notifier.shown).toHaveLength(10);
    expect((await t.run()).status).toBe('completed');
  });

  it('relógio do aparelho atrasado não trava a contagem', async () => {
    const t = await tab();
    await t.launch({ quantity: 3, interval: every30s });
    t.clock.time -= 86_400_000;
    await t.engine.tick();
    await settle();
    expect((await t.run()).nextAt! - t.clock.now()).toBeLessThanOrEqual(30_000);
    await t.clock.advance(60_000);
    expect(t.notifier.shown).toHaveLength(3);
  });

  it('disparo lento de outra aba não é dado como falha antes do tempo limite', async () => {
    const shared = { name: freshName(), clock: new FakeClock(), locks: new FakeLocks() };
    const a = await tab(shared);
    let release = () => {};
    a.notifier.gate = new Promise((resolve) => (release = resolve));
    await a.launch({ quantity: 1 });
    // Segunda aba que também se vê como líder (sem Web Locks).
    await tab({ ...shared, locks: new FakeLocks() });
    await shared.clock.advance(23_000);
    release();
    await settle();
    expect(await a.run()).toMatchObject({ succeeded: 1, failed: 0 });
  });

  it('reabrir após fechar mostra "interrompido"', async () => {
    const name = freshName();
    const clock = new FakeClock();
    const first = await makeTab({ name, clock });
    await first.launch({ quantity: 5 });
    first.close();
    const second = await tab({ name, clock });
    expect((await second.run()).status).toBe('interrupted');
    await clock.advance(600_000);
    expect(second.notifier.shown).toHaveLength(0);
  });

  it('horário programado perdido com o app fechado não dispara atrasado', async () => {
    const name = freshName();
    const clock = new FakeClock();
    const first = await makeTab({ name, clock });
    await first.launch({ startAt: clock.now() + 60_000 });
    first.close();
    clock.time += 3_600_000;
    const second = await tab({ name, clock });
    expect(second.notifier.shown).toHaveLength(0);
    expect((await second.run()).status).toBe('interrupted');
  });

  it.each([true, false])('queda no meio do disparo é reconciliada (visível na bandeja: %s)', async (visible) => {
    const name = freshName();
    const clock = new FakeClock();
    const first = await makeTab({ name, clock });
    first.notifier.gate = new Promise(() => {});
    const id = await first.launch({ quantity: 1 });
    first.close();

    clock.time += 60_000;
    const notifier = new FakeNotifier();
    notifier.isShown = () => Promise.resolve(visible);
    const second = await tab({ name, clock, notifier });
    const [record] = await second.repository.history();
    expect(record).toMatchObject({ id: `${id}:0`, status: visible ? 'sent' : 'failed' });
    expect(await second.run()).toMatchObject({ status: 'completed', succeeded: visible ? 1 : 0, failed: visible ? 0 : 1 });
    expect(notifier.shown).toHaveLength(0);
  });
});

describe('várias abas', () => {
  it('só a líder dispara, e a outra assume quando ela fecha', async () => {
    const shared = { name: freshName(), clock: new FakeClock(), notifier: new FakeNotifier(), locks: new FakeLocks() };
    const a = await makeTab(shared);
    const b = await tab(shared);
    await a.launch({ quantity: 6, interval: every30s });
    await shared.clock.advance(60_000);
    expect(shared.notifier.shown).toHaveLength(3);
    a.close();
    await settle();
    expect((await b.run()).status).toBe('running');
    await shared.clock.advance(600_000);
    expect(shared.notifier.shown).toHaveLength(6);
    expect(new Set(shared.notifier.shown.map((item) => item.tag)).size).toBe(6);
  });

  it('mesmo com duas líderes, a reserva impede duplicidade', async () => {
    const shared = { name: freshName(), clock: new FakeClock(), notifier: new FakeNotifier() };
    const a = await tab({ ...shared, locks: new FakeLocks() });
    await tab({ ...shared, locks: new FakeLocks() });
    await a.launch({ quantity: 8, interval: every30s });
    await shared.clock.advance(3_600_000);
    expect(shared.notifier.shown).toHaveLength(8);
    expect(new Set(shared.notifier.shown.map((item) => item.tag)).size).toBe(8);
  });

  it('uma aba comum pode pausar a líder', async () => {
    const shared = { name: freshName(), clock: new FakeClock(), notifier: new FakeNotifier(), locks: new FakeLocks() };
    const a = await tab(shared);
    const b = await tab(shared);
    const id = await a.launch({ quantity: 6 });
    await b.engine.pause(id);
    await settle();
    await shared.clock.advance(600_000);
    expect(shared.notifier.shown).toHaveLength(1);
  });
});

describe('falhas', () => {
  it.each(['denied', 'default', 'unsupported'] as const)('permissão "%s" impede iniciar', async (state) => {
    const t = await tab();
    t.notifier.state = state;
    await t.engine.create(makeConfig());
    const result = await t.engine.start((await t.run()).id);
    expect(result.ok).toBe(false);
    expect((await t.run()).attempted).toBe(0);
    expect((await t.engine.sendTest(makeConfig())).ok).toBe(false);
    expect(await t.repository.history()).toHaveLength(0);
  });

  it('permissão revogada no meio leva a erro sem gastar disparos, e dá para continuar', async () => {
    const t = await tab();
    const id = await t.launch({ quantity: 3 });
    t.notifier.state = 'denied';
    await t.clock.advance(600_000);
    expect(await t.run()).toMatchObject({ status: 'error', attempted: 1, failed: 0 });
    t.notifier.state = 'granted';
    await t.engine.resume(id);
    await t.clock.advance(600_000);
    expect(await t.run()).toMatchObject({ status: 'completed', succeeded: 3 });
  });

  it('falha da API é registrada e não soma valor; três seguidas param a execução', async () => {
    const t = await tab();
    t.notifier.failWith = new Error('falha do sistema');
    await t.launch({ quantity: 10 });
    await t.clock.advance(3_600_000);
    expect(await t.run()).toMatchObject({ status: 'error', attempted: 3, succeeded: 0, failed: 3, valueCents: 0 });
    const history = await t.repository.history();
    expect(history).toHaveLength(3);
    expect(history[0]).toMatchObject({ status: 'failed', reason: 'falha do sistema' });
  });

  it('falhas isoladas contam na quantidade, sem parar', async () => {
    const t = await tab();
    await t.launch({ quantity: 3 });
    t.notifier.failWith = new Error('x');
    await t.clock.advance(30_000);
    t.notifier.failWith = null;
    await t.clock.advance(600_000);
    expect(await t.run()).toMatchObject({ status: 'completed', attempted: 3, succeeded: 2, failed: 1 });
  });
});

describe('robustez', () => {
  it('com a aba líder parada em segundo plano, a aba visível mantém os disparos', async () => {
    const shared = { name: freshName(), locks: new FakeLocks(), notifier: new FakeNotifier() };
    // O relógio da líder não anda: é o navegador congelando uma aba esquecida.
    await tab(shared);
    const visible = await tab({ ...shared, clock: new FakeClock(), isVisible: () => true });
    await visible.launch({ quantity: 3, interval: every30s });
    await visible.clock.advance(60_000);
    expect(shared.notifier.shown).toHaveLength(3);
    expect(new Set(shared.notifier.shown.map((item) => item.tag)).size).toBe(3);
    expect(await visible.run()).toMatchObject({ status: 'completed', attempted: 3, succeeded: 3 });
  });

  it('abrir uma segunda aba visível não interrompe nem adianta a execução', async () => {
    const shared = { name: freshName(), locks: new FakeLocks(), notifier: new FakeNotifier(), clock: new FakeClock() };
    const first = await tab({ ...shared, isVisible: () => true });
    await first.launch({ quantity: 5, interval: every30s });
    await tab({ ...shared, isVisible: () => true });
    await shared.clock.advance(29_000);
    expect(shared.notifier.shown).toHaveLength(1);
    await shared.clock.advance(1_000);
    expect(shared.notifier.shown).toHaveLength(2);
    expect((await first.run()).status).toBe('running');
  });

  it('com o relógio atrasado, uma nova execução não fica escondida atrás da antiga', async () => {
    const t = await tab();
    await t.engine.cancel(await t.launch({ quantity: 2, interval: every30s }));
    t.clock.time -= 3_600_000;
    const created = await t.engine.create(makeConfig({ quantity: 2 }));
    expect(created.ok).toBe(true);
    expect((await t.run()).status).toBe('waiting');
  });

  it('com o relógio atrasado, o teste avulso não fica bloqueado', async () => {
    const t = await tab();
    await t.engine.sendTest(makeConfig());
    t.clock.time -= 3_600_000;
    expect(await t.engine.sendTest(makeConfig())).toEqual({ ok: true });
  });

  it('aba que fecha no meio do último disparo não deixa a execução presa', async () => {
    const shared = { name: freshName(), locks: new FakeLocks(), clock: new FakeClock() };
    const leader = await tab(shared);
    const stuck = new FakeNotifier();
    stuck.gate = new Promise(() => {});
    const other = await tab({ ...shared, notifier: stuck });
    const id = await leader.launch({ quantity: 1, interval: { mode: 'manual' } });
    void other.engine.fireManual(id);
    await settle();
    other.close();
    await shared.clock.advance(120_000);
    expect(await leader.run()).toMatchObject({ status: 'completed', attempted: 1, succeeded: 0, failed: 1 });
  });
});
