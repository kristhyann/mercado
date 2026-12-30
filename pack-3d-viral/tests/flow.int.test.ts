/** Testes de integração: rotas reais + Firestore emulado + API do Mercado Pago simulada.
 *  Rodar com: npm run test:int (sobe o emulador do Firestore automaticamente). */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createHmac, randomUUID } from 'node:crypto';
import { NextRequest } from 'next/server';
import { startMpMock } from './mp-mock';

const EMU = !!process.env.FIRESTORE_EMULATOR_HOST;
const SECRET = 'segredo-do-webhook-de-teste-123';
const TOKEN = 'TEST-1111111111-token-valido';
const ORIGIN = 'https://loja.teste';

describe.skipIf(!EMU)('fluxo completo de compra (emulador)', () => {
  let mock: Awaited<ReturnType<typeof startMpMock>>;
  let db: typeof import('@/lib/firebase-admin').db;
  let saveMp: typeof import('@/lib/config').saveMp, saveProduct: typeof import('@/lib/config').saveProduct;
  let DEFAULT_PRODUCT: typeof import('@/lib/defaults').DEFAULT_PRODUCT;
  let checkout: typeof import('@/app/api/checkout/route').POST;
  let orderRoute: typeof import('@/app/api/orders/[id]/route').POST;
  let accessRoute: typeof import('@/app/api/orders/[id]/access/route').POST;
  let webhook: typeof import('@/app/api/webhooks/mercadopago/route').POST;
  let pubConfig: typeof import('@/app/api/public/config/route').GET;
  let cron: typeof import('@/app/api/cron/reconcile/route').GET;

  beforeAll(async () => {
    mock = await startMpMock();
    process.env.MP_API_BASE = mock.url;
    process.env.CRON_SECRET = 'cron-secreto-de-teste';
    ({ db } = await import('@/lib/firebase-admin'));
    ({ saveMp, saveProduct } = await import('@/lib/config'));
    ({ DEFAULT_PRODUCT } = await import('@/lib/defaults'));
    checkout = (await import('@/app/api/checkout/route')).POST;
    orderRoute = (await import('@/app/api/orders/[id]/route')).POST;
    accessRoute = (await import('@/app/api/orders/[id]/access/route')).POST;
    webhook = (await import('@/app/api/webhooks/mercadopago/route')).POST;
    pubConfig = (await import('@/app/api/public/config/route')).GET;
    cron = (await import('@/app/api/cron/reconcile/route')).GET;
  });
  afterAll(async () => { await mock?.close(); });
  beforeEach(async () => {
    for (const c of ['orders', 'ratelimits', 'settings', 'audit']) { const s = await db().collection(c).get(); await Promise.all(s.docs.map((d) => d.ref.delete())); }
    await saveMp({ publicKey: 'TEST-public-key-1234567890', accessToken: TOKEN, webhookSecret: SECRET, environment: 'test' });
    await saveProduct({ ...DEFAULT_PRODUCT, salesEnabled: true, deliveryType: 'link', deliveryValue: 'https://drive.google.com/entrega-secreta' });
  });

  const post = (path: string, body: unknown, headers: Record<string, string> = { origin: ORIGIN }) =>
    new NextRequest(`${ORIGIN}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-real-ip': `10.0.0.${Math.floor(Math.random() * 250)}`, ...headers }, body: JSON.stringify(body) });
  const buy = async (extra: Record<string, unknown> = {}, key = randomUUID()) => {
    const r = await checkout(post('/api/checkout', { method: 'pix', idempotencyKey: key, name: 'Maria Silva', email: 'maria@teste.com', ...extra }));
    return { r, j: await r.json(), key };
  };
  const notify = (paymentId: number | string, opts: { secret?: string; sig?: string } = {}) => {
    const ts = String(Math.floor(Date.now() / 1000)); const req = randomUUID();
    const v1 = createHmac('sha256', opts.secret || SECRET).update(`id:${paymentId};request-id:${req};ts:${ts};`).digest('hex');
    return webhook(new NextRequest(`${ORIGIN}/api/webhooks/mercadopago?data.id=${paymentId}&type=payment`, {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-signature': opts.sig || `ts=${ts},v1=${v1}`, 'x-request-id': req },
      body: JSON.stringify({ type: 'payment', action: 'payment.updated', data: { id: String(paymentId) } }),
    }));
  };
  const order = async (id: string) => (await db().collection('orders').doc(id).get()).data()!;
  const status = async (id: string, token: string) => { const r = await orderRoute(post(`/api/orders/${id}`, { token }), { params: Promise.resolve({ id }) }); return { code: r.status, j: await r.json() }; };
  const access = async (id: string, token: string) => { const r = await accessRoute(post(`/api/orders/${id}/access`, { token }), { params: Promise.resolve({ id }) }); return { code: r.status, j: await r.json() }; };

  it('config pública não expõe segredos nem o link de entrega', async () => {
    const j = await (await pubConfig()).json();
    expect(j.salesEnabled).toBe(true); expect(j.publicKey).toBe('TEST-public-key-1234567890');
    expect(JSON.stringify(j)).not.toMatch(/token-valido|segredo|entrega-secreta/);
  });

  it('Pix: valor definido no servidor, QR Code gerado e idempotência', async () => {
    const { r, j, key } = await buy({ transaction_amount: 0.01 });
    expect(r.status).toBe(201);
    const o = await order(j.orderId);
    expect(o.amountCents).toBe(2790); expect(o.status).toBe('pending'); expect(o.pix.qrCode).toMatch(/^0002/);
    const created = mock.calls.filter((c) => c.method === 'POST' && c.path === '/v1/payments');
    expect(created.at(-1)!.body!.transaction_amount).toBe(27.9);
    expect(created.at(-1)!.idem).toMatch(/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/);
    // repetir o envio (duplo clique) não cria outro pagamento
    const n = mock.payments.size;
    const again = await buy({}, key);
    expect(again.j.orderId).toBe(j.orderId); expect(mock.payments.size).toBe(n);
    // pedido pendente não libera o acesso
    expect((await access(j.orderId, j.accessToken)).code).toBe(403);
  });

  it('webhook autenticado aprova, libera acesso uma única vez e é idempotente', async () => {
    const { j } = await buy();
    const pid = Number((await order(j.orderId)).paymentId);
    mock.set(pid, { status: 'approved', status_detail: 'accredited' });
    expect((await notify(pid)).status).toBe(200);
    const o1 = await order(j.orderId);
    expect(o1.status).toBe('approved'); expect(o1.deliveredAt).toBeTruthy();
    expect((await notify(pid)).status).toBe(200);
    expect((await order(j.orderId)).deliveredAt).toBe(o1.deliveredAt);
    const st = await status(j.orderId, j.accessToken);
    expect(st.j.status).toBe('approved'); expect(st.j.pix).toBeUndefined();
    const a = await access(j.orderId, j.accessToken);
    expect(a.code).toBe(200); expect(a.j.url).toBe('https://drive.google.com/entrega-secreta');
    expect((await access(j.orderId, 'token-errado-token-errado-123')).code).toBe(404);
  });

  it('recusa webhook com assinatura inválida ou segredo errado (sem alterar o pedido)', async () => {
    const { j } = await buy();
    const pid = Number((await order(j.orderId)).paymentId);
    mock.set(pid, { status: 'approved', status_detail: 'accredited' });
    expect((await notify(pid, { secret: 'segredo-falso-000000' })).status).toBe(401);
    expect((await notify(pid, { sig: 'ts=1,v1=abc' })).status).toBe(401);
    expect((await order(j.orderId)).status).toBe('pending');
  });

  it('não confia no corpo do webhook: status vem da API do Mercado Pago', async () => {
    const { j } = await buy();
    const pid = Number((await order(j.orderId)).paymentId);
    // MP ainda diz "pending": notificação válida não aprova
    await notify(pid);
    expect((await order(j.orderId)).status).toBe('pending');
  });

  it('bloqueia pagamento aprovado com valor diferente do pedido', async () => {
    const { j } = await buy();
    const pid = Number((await order(j.orderId)).paymentId);
    mock.set(pid, { status: 'approved', status_detail: 'accredited', transaction_amount: 1 });
    await notify(pid);
    const o = await order(j.orderId);
    expect(o.status).toBe('flagged'); expect(o.deliveredAt).toBeUndefined();
    expect((await access(j.orderId, j.accessToken)).code).toBe(403);
  });

  it('notificação atrasada não rebaixa aprovado; estorno revoga o acesso', async () => {
    const { j } = await buy();
    const pid = Number((await order(j.orderId)).paymentId);
    mock.set(pid, { status: 'approved', status_detail: 'accredited' }); await notify(pid);
    mock.set(pid, { status: 'pending', status_detail: 'pending_waiting_transfer' }); await notify(pid);
    expect((await order(j.orderId)).status).toBe('approved');
    mock.set(pid, { status: 'refunded', status_detail: 'refunded' }); await notify(pid);
    expect((await order(j.orderId)).status).toBe('refunded');
    expect((await access(j.orderId, j.accessToken)).code).toBe(403);
  });

  it('acompanhamento reconcilia direto na API (sem webhook) e trata Pix expirado', async () => {
    const { j } = await buy();
    const ref = db().collection('orders').doc(j.orderId);
    const pid = Number((await order(j.orderId)).paymentId);
    mock.set(pid, { status: 'approved', status_detail: 'accredited' });
    await ref.update({ updatedAt: 0 });
    expect((await status(j.orderId, j.accessToken)).j.status).toBe('approved');
    // expiração
    const b = await buy();
    const pid2 = Number((await order(b.j.orderId)).paymentId);
    mock.set(pid2, { status: 'cancelled', status_detail: 'expired' });
    await db().collection('orders').doc(b.j.orderId).update({ updatedAt: 0 });
    expect((await status(b.j.orderId, b.j.accessToken)).j.status).toBe('expired');
  });

  it('cartão: aprovado, recusado com mensagem e desafio 3DS', async () => {
    const card = (token: string) => checkout(post('/api/checkout', { method: 'card', idempotencyKey: randomUUID(), name: 'João Souza', email: 'joao@teste.com', token, paymentMethodId: 'visa', issuerId: '25', installments: 1, identification: { type: 'CPF', number: '12345678909' } })).then((r) => r.json());
    const ok = await card('tok-aprovado-1234');
    expect(ok.status).toBe('approved');
    const sent = mock.calls.filter((c) => c.path === '/v1/payments').at(-1)!.body!;
    expect(sent.three_d_secure_mode).toBe('optional'); expect(sent.installments).toBe(1); expect(sent.transaction_amount).toBe(27.9);
    expect((await order(ok.orderId)).deliveredAt).toBeTruthy();
    const no = await card('tok-recusado-1234');
    expect(no.status).toBe('rejected'); expect(no.message).toMatch(/insuficiente/);
    const ch = await card('tok-desafio-1234');
    expect(ch.status).toBe('pending');
    expect((await status(ch.orderId, ch.accessToken)).j.challenge).toEqual({ url: 'https://acs.teste/challenge', creq: 'creq-abc' });
  });

  it('segurança do checkout: origem, vendas pausadas, limite de tentativas', async () => {
    const bad = await checkout(post('/api/checkout', { method: 'pix', idempotencyKey: randomUUID(), name: 'Ana Lima', email: 'a@b.com' }, { origin: 'https://site-malicioso.com' }));
    expect(bad.status).toBe(403);
    await saveProduct({ ...DEFAULT_PRODUCT, salesEnabled: false, deliveryValue: 'https://x.com/a' });
    expect((await buy()).r.status).toBe(403);
    await saveProduct({ ...DEFAULT_PRODUCT, salesEnabled: true, deliveryValue: 'https://x.com/a' });
    const codes: number[] = [];
    for (let i = 0; i < 8; i++) codes.push((await checkout(post('/api/checkout', { method: 'pix', idempotencyKey: randomUUID(), name: 'Spam Teste', email: 'spam@teste.com' }))).status);
    expect(codes).toContain(429);
  });

  it('cron de reconciliação exige o segredo e atualiza pendentes', async () => {
    const { j } = await buy();
    const pid = Number((await order(j.orderId)).paymentId);
    mock.set(pid, { status: 'approved', status_detail: 'accredited' });
    expect((await cron(new NextRequest(`${ORIGIN}/api/cron/reconcile`))).status).toBe(401);
    const r = await cron(new NextRequest(`${ORIGIN}/api/cron/reconcile`, { headers: { authorization: 'Bearer cron-secreto-de-teste' } }));
    expect((await r.json()).changed).toBeGreaterThanOrEqual(1);
    expect((await order(j.orderId)).status).toBe('approved');
  });

  it('credenciais ficam criptografadas no banco', async () => {
    const raw = JSON.stringify((await db().doc('settings/mercadopago').get()).data());
    expect(raw).not.toContain(TOKEN); expect(raw).not.toContain(SECRET);
  });
});
