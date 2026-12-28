/** Limites que protegem o aparelho contra execuções abusivas e dados grandes demais. */
export const LIMITS = {
  quantity: { min: 1, max: 500 },
  /** Milissegundos entre dois disparos automáticos. */
  interval: { min: 5_000, max: 24 * 60 * 60_000 },
  /** Centavos: de R$ 0,01 a R$ 1.000.000,00. */
  cents: { min: 1, max: 100_000_000 },
  valueList: 50,
  platforms: 40,
  platformName: 40,
  title: 60,
  message: 160,
  orderPrefix: 6,
  orderLength: { min: 5, max: 12 },
  scheduleAhead: 7 * 24 * 60 * 60_000,
  history: [500, 1000, 5000] as readonly number[],
  runsKept: 100,
  imageBytes: 10 * 1024 * 1024,
  imagePixels: 40_000_000,
  iconBytes: 150 * 1024,
  iconSize: 256,
  backupBytes: 12 * 1024 * 1024,
  /** Intervalo mínimo entre disparos acionados pelo toque do usuário. */
  manualCooldown: 1_500,
} as const;

/**
 * Atraso máximo tolerado. O Chrome agrupa temporizadores de abas ocultas em ciclos de até
 * 1 minuto; acima de 2 minutos o sistema de fato suspendeu a página.
 */
export const SUSPENSION_THRESHOLD = 120_000;
export const MAX_CONSECUTIVE_FAILURES = 3;
