export const QUICK_INTERVALS = [
  { ms: 10_000, name: '10 segundos' },
  { ms: 30_000, name: '30 segundos' },
  { ms: 60_000, name: '1 minuto' },
  { ms: 120_000, name: '2 minutos' },
  { ms: 300_000, name: '5 minutos' },
  { ms: 600_000, name: '10 minutos' },
  { ms: 1_800_000, name: '30 minutos' },
  { ms: 3_600_000, name: '1 hora' },
];

/** Botões − e +: passos maiores conforme a quantidade cresce. */
export function stepQuantity(value: number, direction: 1 | -1): number {
  const step = (at: number) => (at < 10 ? 1 : at < 50 ? 5 : 10);
  if (!Number.isFinite(value)) return 1;
  if (direction === 1) return (Math.floor(value / step(value)) + 1) * step(value);
  return Math.max(1, (Math.ceil(value / step(value - 1)) - 1) * step(value - 1));
}
