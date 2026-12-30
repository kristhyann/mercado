/** Log com dados sensíveis removidos (tokens, e-mails, CPFs, códigos Pix). */
const RULES: [RegExp, string][] = [
  [/(APP_USR|TEST)-[\w-]{10,}/g, '[token]'],
  [/Bearer\s+[\w.-]+/gi, 'Bearer [token]'],
  [/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[email]'],
  [/\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g, '[cpf]'],
  [/000201[\w.\-\s*@:/]{20,}/g, '[pix]'],
];
export function scrub(v: unknown): string {
  let s = typeof v === 'string' ? v : v instanceof Error ? `${v.name}: ${v.message}` : safeJson(v);
  for (const [r, x] of RULES) s = s.replace(r, x);
  return s.slice(0, 2000);
}
function safeJson(v: unknown) { try { return JSON.stringify(v); } catch { return String(v); } }
export const log = {
  info: (msg: string, data?: unknown) => console.log(`[info] ${msg}`, data === undefined ? '' : scrub(data)),
  warn: (msg: string, data?: unknown) => console.warn(`[warn] ${msg}`, data === undefined ? '' : scrub(data)),
  error: (msg: string, data?: unknown) => console.error(`[erro] ${msg}`, data === undefined ? '' : scrub(data)),
};
