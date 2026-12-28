/**
 * Remove caracteres de controle e marcas bidirecionais (que permitem disfarçar texto)
 * e limita o tamanho por caractere visível, sem partir emojis.
 */
export function cleanText(input: string, max: number): string {
  const text = input
    .normalize('NFC')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u001f\u007f-\u009f\u200e\u200f\u2028-\u202e\u2066-\u2069]+/g, ' ')
    .trim();
  const graphemes = [...new Intl.Segmenter('pt-BR').segment(text)];
  return graphemes.length <= max
    ? text
    : graphemes
        .slice(0, max)
        .map((part) => part.segment)
        .join('')
        .trim();
}
