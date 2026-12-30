import 'server-only';

/** Lê variáveis de ambiente do servidor. Nunca importar em componentes de cliente. */
export function env(name: string): string | undefined {
  const v = process.env[name];
  return v && v.trim() ? v.trim() : undefined;
}
export function requireEnv(name: string): string {
  const v = env(name);
  if (!v) throw new Error(`Variável de ambiente ausente: ${name}`);
  return v;
}
/** URL pública do site (sem barra no final). */
export function appUrl(): string {
  const v = env('APP_URL') || (env('VERCEL_PROJECT_PRODUCTION_URL') ? `https://${env('VERCEL_PROJECT_PRODUCTION_URL')}` : 'http://localhost:3000');
  return v.replace(/\/+$/, '');
}
export const MP_API_BASE = () => (env('MP_API_BASE') || 'https://api.mercadopago.com').replace(/\/+$/, '');
