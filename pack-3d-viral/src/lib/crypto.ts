import 'server-only';
import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { requireEnv } from './env';

/** Chave AES-256 vinda do ambiente (CREDENTIALS_ENCRYPTION_KEY, 32 bytes em base64). */
function key(): Buffer {
  const k = Buffer.from(requireEnv('CREDENTIALS_ENCRYPTION_KEY'), 'base64');
  if (k.length !== 32) throw new Error('CREDENTIALS_ENCRYPTION_KEY deve ter 32 bytes em base64');
  return k;
}
/** Criptografa com AES-256-GCM. Formato: v1.iv.tag.dados (base64url). */
export function encrypt(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key(), iv);
  const data = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return ['v1', iv.toString('base64url'), c.getAuthTag().toString('base64url'), data.toString('base64url')].join('.');
}
export function decrypt(box: string): string {
  const [v, iv, tag, data] = box.split('.');
  if (v !== 'v1' || !iv || !tag || !data) throw new Error('Formato criptografado inválido');
  const d = createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64url'));
  d.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([d.update(Buffer.from(data, 'base64url')), d.final()]).toString('utf8');
}
export const randomToken = (bytes = 32) => randomBytes(bytes).toString('base64url');
export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}
/** Mostra só o final de um segredo (para o painel). */
export const mask = (s?: string) => (s ? `••••${s.slice(-4)}` : '');
