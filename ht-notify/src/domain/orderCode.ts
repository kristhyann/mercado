import { LIMITS } from './limits';
import type { RandomInt } from './random';
import type { OrderCodeConfig } from './types';

/** Sem 0/O e 1/I, que se confundem na leitura. */
const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
export const DEMO_MARK = 'DEMO';

export const cleanPrefix = (input: string): string =>
  input
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, LIMITS.orderPrefix);

/** DEMO + dia e mês + prefixo opcional + parte aleatória. O marcador DEMO é sempre preservado. */
export function generateOrderCode(config: OrderCodeConfig, at: number, random: RandomInt): string {
  const date = new Date(at);
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const tail = Array.from({ length: config.length }, () => ALPHABET[random(ALPHABET.length)]).join('');
  return `${DEMO_MARK}${day}${month}${cleanPrefix(config.prefix)}${tail}`;
}
