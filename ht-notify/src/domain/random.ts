/** Inteiro uniforme em [0, max), com fonte criptográfica e sem viés de módulo. */
export type RandomInt = (max: number) => number;

export const secureRandomInt: RandomInt = (max) => {
  if (!Number.isSafeInteger(max) || max < 1 || max > 2 ** 32) throw new RangeError('max inválido');
  const limit = Math.floor(2 ** 32 / max) * max;
  const buffer = new Uint32Array(1);
  let value: number;
  do {
    crypto.getRandomValues(buffer);
    value = buffer[0] ?? 0;
  } while (value >= limit);
  return value % max;
};

export const randomBetween = (min: number, max: number, random: RandomInt): number =>
  min + random(max - min + 1);

export function newId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}
