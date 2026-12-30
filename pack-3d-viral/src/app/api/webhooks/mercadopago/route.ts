import type { NextRequest } from 'next/server';
import { WebhookSignatureValidator, InvalidWebhookSignatureError } from 'mercadopago';
import { getMpRuntime } from '@/lib/config';
import { mp, MpError } from '@/lib/mercadopago';
import { applyPayment } from '@/lib/orders';
import { fail, json } from '@/lib/http';
import { log } from '@/lib/log';

export const dynamic = 'force-dynamic';

/** Webhook do Mercado Pago (tópico "payment").
 *  1) valida a assinatura x-signature com o segredo configurado no painel;
 *  2) NUNCA confia no corpo: busca o pagamento direto na API do Mercado Pago;
 *  3) aplica o status ao pedido de forma idempotente. */
export async function POST(req: NextRequest) {
  const url = req.nextUrl;
  let body: { type?: string; topic?: string; action?: string; data?: { id?: string | number } } = {};
  try { body = JSON.parse((await req.text()).slice(0, 20000) || '{}'); } catch { /* corpo inválido */ }
  const type = body.type || url.searchParams.get('type') || url.searchParams.get('topic') || '';
  const rawId = url.searchParams.get('data.id') || url.searchParams.get('id') || (body.data?.id != null ? String(body.data.id) : '');
  const dataId = /^[a-z0-9]+$/i.test(rawId) ? rawId.toLowerCase() : '';

  const cred = await getMpRuntime();
  if (!cred) return fail(503, 'nao_configurado');
  if (!cred.webhookSecret) { log.error('webhook recebido sem segredo configurado no painel: rejeitado'); return fail(401, 'segredo_nao_configurado'); }
  try {
    WebhookSignatureValidator.validate({
      xSignature: req.headers.get('x-signature') ?? undefined,
      xRequestId: req.headers.get('x-request-id') ?? undefined,
      dataId: url.searchParams.get('data.id') ? dataId : undefined,
      secret: cred.webhookSecret,
      toleranceSeconds: 60 * 60 * 24, // as retentativas do MP reaproveitam o ts original
    });
  } catch (e) {
    log.warn('assinatura de webhook inválida', e instanceof InvalidWebhookSignatureError ? e.reason : 'erro');
    return fail(401, 'assinatura_invalida');
  }
  if (type !== 'payment' || !dataId || !/^\d+$/.test(dataId)) return json({ ok: true, ignored: true });
  try {
    const pay = await mp.getPayment(cred.accessToken, dataId);
    const st = await applyPayment(pay);
    return json({ ok: true, status: st });
  } catch (e) {
    if (e instanceof MpError && e.status === 404) return json({ ok: true, ignored: 'not_found' });
    log.error('falha ao processar webhook', e instanceof MpError ? { status: e.status } : e);
    return fail(500, 'erro'); // o Mercado Pago tentará de novo
  }
}
