import type { NextRequest } from 'next/server';
import { checkoutSchema } from '@/lib/validation';
import { CheckoutError, createCheckout } from '@/lib/orders';
import { clientIp, fail, json, readJson, sameOrigin } from '@/lib/http';
import { rateLimit } from '@/lib/ratelimit';
import { log } from '@/lib/log';

export const dynamic = 'force-dynamic';
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return fail(403, 'origem_invalida');
  let body: unknown;
  try { body = await readJson(req); } catch { return fail(400, 'json_invalido'); }
  const parsed = checkoutSchema.safeParse(body);
  if (!parsed.success) return fail(400, 'dados_invalidos', { message: parsed.error.issues[0]?.message || 'Dados inválidos' });
  const ip = clientIp(req);
  try {
    const okIp = await rateLimit('checkout-ip', ip, 10, 600);
    const okMail = await rateLimit('checkout-email', parsed.data.email, 6, 600);
    if (!okIp || !okMail) return fail(429, 'muitas_tentativas', { message: 'Muitas tentativas. Aguarde alguns minutos.' });
    const r = await createCheckout(parsed.data);
    return json(r, 201);
  } catch (e) {
    if (e instanceof CheckoutError) return fail(e.http, e.code, { message: e.message });
    log.error('checkout', e);
    return fail(500, 'erro_interno', { message: 'Erro inesperado. Tente novamente.' });
  }
}
