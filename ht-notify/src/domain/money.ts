import { LIMITS } from './limits';

const formatter = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export function formatCents(cents: number): string {
  // O Intl separa "R$" com espaço não separável; o espaço comum facilita buscar e copiar.
  return formatter.format(cents / 100).replace(/\u00a0/g, ' ');
}

/** Lê "1.234,56", "R$ 19,90", "19.90" ou "19" sem passar por ponto flutuante. */
export function parseCents(input: string): number | null {
  const text = input.replace(/R\$|\s/g, '');
  const match =
    /^(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?$/.exec(text) ?? /^(\d+)\.(\d{1,2})$/.exec(text);
  if (!match?.[1]) return null;
  const whole = match[1].replaceAll('.', '');
  if (whole.length > 10) return null;
  return Number.parseInt(whole + (match[2] ?? '').padEnd(2, '0'), 10);
}

export function isValidCents(value: unknown): value is number {
  return (
    Number.isSafeInteger(value) &&
    (value as number) >= LIMITS.cents.min &&
    (value as number) <= LIMITS.cents.max
  );
}
