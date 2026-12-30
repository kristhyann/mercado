import type { NextRequest } from 'next/server';
import { FieldValue } from 'firebase-admin/firestore';
import { getOrder, tokenMatches } from '@/lib/orders';
import { getProduct } from '@/lib/config';
import { bucket, db } from '@/lib/firebase-admin';
import { clientIp, fail, json, readJson, sameOrigin } from '@/lib/http';
import { rateLimit } from '@/lib/ratelimit';
import { log } from '@/lib/log';

export const dynamic = 'force-dynamic';
/** Libera o material somente para pedido APROVADO e com token válido. */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  if (!sameOrigin(req)) return fail(403, 'origem_invalida');
  const { id } = await ctx.params;
  let token = '';
  try { token = String(((await readJson(req, 2000)) as { token?: string }).token || ''); } catch { return fail(400, 'json_invalido'); }
  if (!(await rateLimit('access', clientIp(req), 30, 600))) return fail(429, 'muitas_tentativas');
  const o = await getOrder(id);
  if (!o || !tokenMatches(o, token)) return fail(404, 'pedido_nao_encontrado');
  if (o.status !== 'approved') return fail(403, 'pagamento_nao_aprovado');
  const p = await getProduct();
  if (!p.deliveryValue) return fail(503, 'entrega_nao_configurada', { message: `Entrega em configuração. Fale com o suporte: ${p.supportContact}` });
  let url = p.deliveryValue;
  if (p.deliveryType === 'storage') {
    try {
      [url] = await bucket().file(p.deliveryValue).getSignedUrl({ action: 'read', expires: Date.now() + 15 * 60_000, version: 'v4' });
    } catch (e) { log.error('falha ao assinar arquivo de entrega', e); return fail(503, 'entrega_indisponivel', { message: `Tente novamente em instantes ou fale com o suporte: ${p.supportContact}` }); }
  }
  await db().collection('orders').doc(id).update({ accessCount: FieldValue.increment(1), lastAccessAt: Date.now() });
  return json({ url });
}
