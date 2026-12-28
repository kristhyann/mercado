import { describe, expect, it } from 'vitest';
import { newPlatform } from '../../src/domain/defaults';
import { DEMO_LINE, renderMessage } from '../../src/domain/message';
import { formatCents, isValidCents, parseCents } from '../../src/domain/money';
import { cleanPrefix, generateOrderCode } from '../../src/domain/orderCode';
import {
  pickEvent,
  pickInterval,
  pickKind,
  pickValue,
  projectedDuration,
  projectedTotal,
} from '../../src/domain/planner';
import { secureRandomInt } from '../../src/domain/random';
import { can, createRun, transition } from '../../src/domain/runMachine';
import { cleanText } from '../../src/domain/text';
import type { RunStatus, ValueConfig } from '../../src/domain/types';
import { validateProgram } from '../../src/domain/validation';
import { makeConfig } from '../helpers';

const times = <T>(count: number, make: (index: number) => T) => Array.from({ length: count }, (_, i) => make(i));

describe('dinheiro', () => {
  it.each([
    ['19,90', 1990],
    ['R$ 19,90', 1990],
    ['1.234,56', 123456],
    ['1.234.567,8', 123456780],
    ['19.90', 1990],
    ['0,07', 7],
    ['1.234', 123400],
    ['35', 3500],
  ])('lê %s', (text, cents) => expect(parseCents(text)).toBe(cents));

  it.each(['', 'abc', '1,234', '-5', '1.23.4', '1e5', '19,90,1', '99999999999'])('recusa "%s"', (text) =>
    expect(parseCents(text)).toBeNull(),
  );

  it('formata em pt-BR', () => {
    expect(formatCents(1990)).toBe('R$ 19,90');
    expect(formatCents(123456789)).toBe('R$ 1.234.567,89');
  });

  it('não acumula erro de ponto flutuante', () => {
    expect(times(1000, () => 10).reduce((a, b) => a + b)).toBe(10000);
    expect(formatCents(projectedTotal({ mode: 'fixed', cents: 1990 }, 50).min)).toBe('R$ 995,00');
  });

  it('só aceita centavos inteiros dentro do limite', () => {
    expect([1, 1990, 100_000_000].every(isValidCents)).toBe(true);
    expect([0, -1, 19.9, Number.NaN, Infinity, '1990', 100_000_001].some(isValidCents)).toBe(false);
  });
});

describe('valores, tipos e eventos', () => {
  it('valor aleatório respeita os dois extremos', () => {
    const value = { mode: 'random', minCents: 1990, maxCents: 1993 } as const;
    const picked = new Set(times(400, (seq) => pickValue(value, seq, secureRandomInt)));
    expect([...picked].sort()).toEqual([1990, 1991, 1992, 1993]);
  });

  it('lista em ordem recomeça ao terminar', () => {
    const value: ValueConfig = { mode: 'list', cents: [1, 2, 3], pick: 'sequence' };
    expect(times(5, (seq) => pickValue(value, seq, secureRandomInt))).toEqual([1, 2, 3, 1, 2]);
    expect(projectedTotal(value, 5)).toEqual({ min: 9, max: 9 });
  });

  it('modos de tipo', () => {
    const kinds = (kindMode: 'sale' | 'commission' | 'alternate' | 'random', count = 4) =>
      times(count, (seq) => pickKind(makeConfig({ kindMode }), seq, secureRandomInt));
    expect(new Set(kinds('sale'))).toEqual(new Set(['sale']));
    expect(new Set(kinds('commission'))).toEqual(new Set(['commission']));
    expect(kinds('alternate')).toEqual(['sale', 'commission', 'sale', 'commission']);
    expect(new Set(kinds('random', 100)).size).toBe(2);
  });

  it('nunca combina "Venda aprovada" com comissão', () => {
    const config = makeConfig({ kindMode: 'alternate', events: ['sale_approved', 'commission_approved'] });
    for (const seq of times(10, (i) => i)) {
      const kind = pickKind(config, seq, secureRandomInt);
      expect(pickEvent(config, kind, seq, secureRandomInt)).toBe(`${kind}_approved`);
    }
  });

  it('no modo alternado percorre todos os eventos dos dois tipos', () => {
    const config = makeConfig({ kindMode: 'alternate', events: ['pix_issued', 'pix_approved'] });
    const seen = new Set(
      times(4, (seq) => {
        const kind = pickKind(config, seq, secureRandomInt);
        return `${kind}:${pickEvent(config, kind, seq, secureRandomInt)}`;
      }),
    );
    expect(seen.size).toBe(4);
  });

  it('intervalos', () => {
    expect(pickInterval({ mode: 'manual' }, secureRandomInt)).toBeNull();
    expect(pickInterval({ mode: 'fixed', ms: 30_000 }, secureRandomInt)).toBe(30_000);
    for (const ms of times(200, () => pickInterval({ mode: 'random', minMs: 5000, maxMs: 5010 }, secureRandomInt))) {
      expect(ms).toBeGreaterThanOrEqual(5000);
      expect(ms).toBeLessThanOrEqual(5010);
    }
  });

  it('duração prevista considera o primeiro disparo', () => {
    const minute = { mode: 'fixed', ms: 60_000 } as const;
    expect(projectedDuration(minute, 50, 'immediate')).toEqual({ min: 49 * 60_000, max: 49 * 60_000 });
    expect(projectedDuration(minute, 50, 'delayed')).toEqual({ min: 50 * 60_000, max: 50 * 60_000 });
    expect(projectedDuration({ mode: 'random', minMs: 5_000, maxMs: 9_000 }, 3, 'immediate')).toEqual({
      min: 10_000,
      max: 18_000,
    });
    expect(projectedDuration({ mode: 'manual' }, 3, 'delayed')).toBeNull();
  });
});

describe('mensagem', () => {
  const platform = newPlatform('p', 0);
  const base = { platform, valueCents: 1990, orderCode: 'DEMO2812AB34', customMessage: 'Oba, {tipo} de {valor}' };

  it('segue os exemplos da especificação', () => {
    expect(renderMessage({ ...base, event: 'pix_approved', kind: 'sale' })).toEqual({
      title: 'Minha Plataforma',
      body: `Pix aprovado! Venda: R$ 19,90 | Pedido: DEMO2812AB34\n${DEMO_LINE}`,
    });
    expect(renderMessage({ ...base, event: 'pix_approved', kind: 'commission' }).body).toContain(
      'Pix aprovado! Comissão: R$ 19,90',
    );
  });

  it('mantém a identificação de demonstração em qualquer mensagem', () => {
    const custom = renderMessage({ ...base, event: 'custom', kind: 'sale' });
    expect(custom.body).toBe(`Oba, Venda de R$ 19,90\n${DEMO_LINE}`);
    const blank = renderMessage({ ...base, platform: { ...platform, defaultMessage: '' }, event: 'pix_issued', kind: 'sale' });
    expect(blank.body.endsWith(DEMO_LINE)).toBe(true);
  });

  it('não expande campos vindos de outros campos nem propriedades internas', () => {
    const tricky = { ...platform, name: '{valor}', defaultMessage: '{plataforma} {constructor}' };
    expect(renderMessage({ ...base, platform: tricky, event: 'pix_approved', kind: 'sale' }).body).toContain(
      '{valor} {constructor}',
    );
  });
});

describe('código de pedido', () => {
  const at = new Date(2026, 11, 28).getTime();
  it('começa com DEMO, dia, mês e prefixo', () => {
    expect(generateOrderCode({ prefix: 'paz-', length: 7 }, at, secureRandomInt)).toMatch(/^DEMO2812PAZ[2-9A-HJ-NP-Z]{7}$/);
  });
  it('limpa o prefixo', () => expect(cleanPrefix(' a-b!çd1234567')).toBe('ABD123'));
  it('não repete em 20 mil gerações', () => {
    const codes = new Set(times(20_000, () => generateOrderCode({ prefix: '', length: 8 }, at, secureRandomInt)));
    expect(codes.size).toBe(20_000);
  });
});

describe('texto', () => {
  it('remove controles e marcas bidirecionais e respeita emojis', () => {
    expect(cleanText('  a\u0000b\u202Ec\n ', 10)).toBe('a b c');
    expect(cleanText('👨‍👩‍👧👨‍👩‍👧👨‍👩‍👧', 2)).toBe('👨‍👩‍👧👨‍👩‍👧');
  });
});

describe('validação da programação', () => {
  const now = 1_000_000;
  const check = (patch: Parameters<typeof makeConfig>[0]) => Object.keys(validateProgram(makeConfig(patch), now));

  it('aceita o padrão', () => expect(check({})).toEqual([]));
  it.each([0, 501, 1.5, Number.NaN])('recusa quantidade %s', (quantity) =>
    expect(check({ quantity })).toEqual(['quantity']),
  );
  it('recusa intervalos inconsistentes', () => {
    expect(check({ interval: { mode: 'fixed', ms: 4999 } })).toEqual(['interval']);
    expect(check({ interval: { mode: 'random', minMs: 9000, maxMs: 9000 } })).toEqual(['interval']);
    expect(check({ interval: { mode: 'fixed', ms: Number.NaN } })).toEqual(['interval']);
  });
  it('recusa valores inconsistentes', () => {
    expect(check({ value: { mode: 'fixed', cents: 0 } })).toEqual(['value']);
    expect(check({ value: { mode: 'random', minCents: 500, maxCents: 100 } })).toEqual(['value']);
    expect(check({ value: { mode: 'list', cents: [], pick: 'random' } })).toEqual(['value']);
    expect(check({ value: { mode: 'list', cents: [100, 0], pick: 'random' } })).toEqual(['value']);
  });
  it('exige evento compatível com cada tipo', () => {
    expect(check({ events: [] })).toEqual(['events']);
    expect(check({ kindMode: 'alternate', events: ['sale_approved'] })).toEqual(['events']);
  });
  it('recusa horário no passado, inválido ou distante', () => {
    for (const startAt of [now, Number.NaN, now + 8 * 86_400_000]) expect(check({ startAt })).toEqual(['startAt']);
  });
});

describe('máquina de estados', () => {
  const run = createRun('r', makeConfig(), 1000);
  it('estados finais não aceitam ações', () => {
    for (const status of ['completed', 'cancelled'] satisfies RunStatus[]) {
      for (const action of ['start', 'pause', 'resume', 'cancel', 'interrupt', 'fail', 'complete'] as const) {
        expect(can(status, action)).toBe(false);
        expect(transition({ ...run, status }, action, 1)).toBeNull();
      }
    }
  });
  it('pausa guarda o tempo que falta e continuar o devolve', () => {
    const paused = transition({ ...run, status: 'running', nextAt: 10_000 }, 'pause', 4_000);
    expect(paused).toMatchObject({ status: 'paused', nextAt: null, remainingMs: 6_000 });
    expect(transition(paused!, 'resume', 100_000)).toMatchObject({ status: 'running', nextAt: 106_000 });
  });
});
