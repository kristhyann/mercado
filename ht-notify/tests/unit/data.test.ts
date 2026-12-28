import { describe, expect, it, vi } from 'vitest';
import { DEMO_NOTICE, parseBackup, serializeBackup } from '../../src/domain/backup';
import { defaultSettings, newPlatform, newProgram } from '../../src/domain/defaults';
import { EMPTY_FILTER, filterHistory, historyToCsv, programFromRecord } from '../../src/domain/history';
import { parsePlatform, parseRun } from '../../src/domain/parse';
import { createRun } from '../../src/domain/runMachine';
import type { HistoryRecord } from '../../src/domain/types';
import { buildOptions } from '../../src/engine/notifier';
import { clampCrop, cropRect, decodeImage, sniffImage, validateImage } from '../../src/image/icon';
import { detectGuide } from '../../src/pwa/install';
import { stepQuantity } from '../../src/ui/options';
import { readableOn } from '../../src/ui/platform';
import { makeConfig } from '../helpers';

const platform = newPlatform('p1', 5);
const settings = defaultSettings('p1');
const program = newProgram(platform, settings);
const backup = () => JSON.parse(serializeBackup({ settings, platforms: [platform], program }, 0)) as Record<string, unknown>;

describe('backup', () => {
  it('ida e volta preserva tudo e traz o aviso', () => {
    const text = serializeBackup({ settings, platforms: [platform], program }, 0);
    expect(text).toContain(DEMO_NOTICE);
    expect(parseBackup(text)).toEqual({ ok: true, skipped: 0, data: { settings, platforms: [platform], program } });
  });

  it.each([
    ['texto solto', 'não é json'],
    ['null', 'null'],
    ['outro app', '{"app":"outro","schema":1}'],
    ['versão futura', JSON.stringify({ ...backup(), schema: 2 })],
    ['sem plataformas', JSON.stringify({ ...backup(), platforms: [] })],
    ['plataformas inválidas', JSON.stringify({ ...backup(), platforms: [{ id: 1 }, null, 'x'] })],
    ['configurações corrompidas', JSON.stringify({ ...backup(), settings: 7 })],
  ])('recusa %s', (_name, text) => expect(parseBackup(text).ok).toBe(false));

  it('descarta itens ruins e ícones que não sejam imagem embutida', () => {
    const result = parseBackup(
      JSON.stringify({
        ...backup(),
        platforms: [
          { ...platform, icon: 'https://exemplo.com/a.png', color: 'red;}', defaultValueCents: 1.5 },
          { ...platform, id: '../x' },
        ],
      }),
    );
    expect(result).toMatchObject({ ok: true, skipped: 1 });
    if (result.ok) {
      expect(result.data.platforms[0]).toMatchObject({ icon: null, color: '#1f7a5c', defaultValueCents: 1990 });
    }
  });

  it('aceita programações salvas antes da opção de primeiro disparo', () => {
    // JSON.stringify omite campos undefined, como em um arquivo antigo.
    const result = parseBackup(JSON.stringify({ ...backup(), program: { ...program, firstShot: undefined } }));
    expect(result.ok && result.data.program?.firstShot).toBe('immediate');
  });

  it('não aceita SVG como ícone', () =>
    expect(parsePlatform({ ...platform, icon: 'data:image/svg+xml;base64,AAAA' })?.icon).toBeNull());
});

describe('execução corrompida', () => {
  const run = createRun('r1', makeConfig({ quantity: 5 }), 1);
  it('aceita a íntegra', () => expect(parseRun(structuredClone(run))).toEqual(run));
  it.each([{ attempted: 6 }, { attempted: 1, succeeded: 2 }, { status: 'voando' }, { valueCents: -1 }, { config: null }])(
    'recusa %o',
    (patch) => expect(parseRun({ ...run, ...patch })).toBeNull(),
  );
});

const record = (patch: Partial<HistoryRecord>): HistoryRecord => ({
  id: 'r1:0', runId: 'r1', seq: 0, platformId: 'p1', platformName: 'Loja Ação', platformColor: '#111111',
  kind: 'sale', event: 'pix_approved', valueCents: 1990, orderCode: 'DEMO2812ABC', title: 'Loja', message: 'Oi',
  at: new Date(2026, 11, 28, 23, 59).getTime(), status: 'sent', reason: null, ...patch,
});

describe('histórico', () => {
  const records = [
    record({}),
    record({ id: 'b', kind: 'commission', platformId: 'p2', at: new Date(2026, 11, 27, 0, 0).getTime() }),
  ];
  const ids = (patch: object) => filterHistory(records, { ...EMPTY_FILTER, ...patch }).map((item) => item.id);

  it('pesquisa sem acento nem caixa', () => expect(ids({ query: 'ACAO' })).toHaveLength(2));
  it('filtra por plataforma e tipo', () => {
    expect(ids({ platformId: 'p2' })).toEqual(['b']);
    expect(ids({ kind: 'sale' })).toEqual(['r1:0']);
  });
  it('o período inclui o dia inteiro nas duas pontas', () => {
    expect(ids({ from: '2026-12-28', to: '2026-12-28' })).toEqual(['r1:0']);
    expect(ids({ to: '2026-12-27' })).toEqual(['b']);
  });

  it('CSV avisa que é simulado e neutraliza fórmulas', () => {
    const csv = historyToCsv([record({ platformName: '=HYPERLINK("x")' })]);
    expect(csv).toContain(DEMO_NOTICE);
    expect(csv).toContain('"SIMULADO"');
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
  });

  it('reutiliza a execução original ou, na falta dela, o próprio registro', () => {
    const run = createRun('r1', makeConfig({ quantity: 42 }), 1);
    expect(programFromRecord(record({}), run, [platform], platform, settings).quantity).toBe(42);
    expect(programFromRecord(record({ valueCents: 777 }), null, [], platform, settings)).toMatchObject({
      platformId: 'p1',
      value: { mode: 'fixed', cents: 777 },
      startAt: null,
    });
  });
});

describe('imagens', () => {
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0];
  it('reconhece pela assinatura, não pela extensão', async () => {
    expect(sniffImage(new Uint8Array(png))).toBe('png');
    expect(sniffImage(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe('jpeg');
    expect(sniffImage(new TextEncoder().encode('RIFF0000WEBP'))).toBe('webp');
    expect(sniffImage(new TextEncoder().encode('RIFF0000WAVE'))).toBeNull();
    await expect(validateImage(new File(['<svg/>'], 'a.png', { type: 'image/png' }))).rejects.toThrow('Formato');
  });
  it('recusa vazio, grande demais e corrompido', async () => {
    await expect(validateImage(new Blob([]))).rejects.toThrow('vazio');
    await expect(validateImage(new Blob([new Uint8Array(10 * 1024 * 1024 + 1)]))).rejects.toThrow('10 MB');
    vi.stubGlobal('createImageBitmap', () => Promise.reject(new Error('decode')));
    await expect(decodeImage(new Blob([new Uint8Array(png)]))).rejects.toThrow('corrompido');
    vi.unstubAllGlobals();
  });
  it('o recorte nunca sai da imagem', () => {
    expect(cropRect({ zoom: 1, x: 0, y: 0 }, 400, 200)).toEqual({ x: 0, y: 0, side: 200 });
    expect(cropRect({ zoom: 2, x: 9, y: 9 }, 400, 200)).toEqual({ x: 300, y: 100, side: 100 });
    expect(clampCrop({ zoom: 99, x: 0.5, y: 0.5 }, 10, 10).zoom).toBe(4);
  });
});

describe('opções da notificação', () => {
  const request = { title: 't', body: 'b', tag: 'x', icon: null, at: 1 };
  it('nunca combina silent com vibrate (a API lançaria TypeError)', () => {
    for (const alerts of [
      { sound: true, vibrate: true, silent: true },
      { sound: false, vibrate: true, silent: false },
    ]) {
      const options = buildOptions({ ...request, alerts }, 'i', 'b');
      expect(options.silent).toBe(true);
      expect(options).not.toHaveProperty('vibrate');
    }
  });
  it('vibração ligada e desligada', () => {
    const vibrate = (on: boolean) =>
      buildOptions({ ...request, alerts: { sound: true, vibrate: on, silent: false } }, 'i', 'b').vibrate;
    expect(vibrate(true)).toHaveLength(3);
    expect(vibrate(false)).toEqual([]);
  });
});

describe('interface', () => {
  it('botões de quantidade andam em passos e nunca saem de 1', () => {
    const walk = (from: number, direction: 1 | -1, count: number) => {
      const seen = [from];
      for (let i = 0; i < count; i++) seen.push(stepQuantity(seen.at(-1)!, direction));
      return seen;
    };
    expect(walk(8, 1, 4)).toEqual([8, 9, 10, 15, 20]);
    expect(walk(45, 1, 2)).toEqual([45, 50, 60]);
    expect(walk(60, -1, 3)).toEqual([60, 50, 45, 40]);
    expect(walk(11, -1, 3)).toEqual([11, 10, 9, 8]);
    expect(stepQuantity(1, -1)).toBe(1);
    expect(stepQuantity(Number.NaN, 1)).toBe(1);
  });
  it('guia de instalação por navegador', () => {
    expect(detectGuide('Mozilla/5.0 (iPhone) Version/17 Safari/604', 5)).toBe('ios-safari');
    expect(detectGuide('Mozilla/5.0 (iPhone) CriOS/120 Safari/604', 5)).toBe('ios-other');
    expect(detectGuide('Mozilla/5.0 (Macintosh) Version/17 Safari/605', 5)).toBe('ios-safari');
    expect(detectGuide('Mozilla/5.0 (Linux; Android 14) Chrome/120', 5)).toBe('android');
    expect(detectGuide('Mozilla/5.0 (X11) Gecko Firefox/120', 0)).toBe('firefox-desktop');
    expect(detectGuide('Mozilla/5.0 (Windows) Chrome/120 Safari/537', 0)).toBe('desktop');
  });
  it('contraste do monograma', () => {
    expect(readableOn('#f2b705')).toBe('#000000');
    expect(readableOn('#0b57d0')).toBe('#ffffff');
  });
});
