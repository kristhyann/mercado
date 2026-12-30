import type { NextRequest } from 'next/server';
import { getOrder, publicOrder, reconcileOrder, tokenMatches } from '@/lib/orders';
import { getProduct } from '@/lib/config';
import { clientIp, fail, json, readJson } from '@/lib/http';
import { rateLimit } from '@/lib/ratelimit';

export const dynamic = 'force-dynamic';
/** Acompanhamento do pedido. O token vai no corpo (POST) para não aparecer em URLs e logs. */
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  let token = '';
  try { token = String(((await readJson(req, 2000)) as { token?: string }).token || ''); } catch { return fail(400, 'json_invalido'); }
  if (!(await rateLimit('order-poll', clientIp(req), 120, 60))) return fail(429, 'muitas_tentativas');
  let o = await getOrder(id);
  if (!o || !tokenMatches(o, token)) return fail(404, 'pedido_nao_encontrado');
  // Consulta o Mercado Pago no máximo a cada 8 s por pedido (o webhook também atualiza).
  if ((o.status === 'pending' || o.status === 'created') && Date.now() - o.updatedAt > 8000) {
    await reconcileOrder(o);
    o = (await getOrder(id))!;
  }
  const p = await getProduct();
  return json(publicOrder(o, p.supportContact));
}
