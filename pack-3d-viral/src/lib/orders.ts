import 'server-only';
import { FieldValue } from 'firebase-admin/firestore';
import { db } from './firebase-admin';
import { getMpRuntime, getProduct } from './config';
import { mp, mapStatus, MpError, rejectMessage, type MpPayment } from './mercadopago';
import { randomToken, sha256 } from './crypto';
import { appUrl } from './env';
import { log } from './log';
import { sendAccessEmail } from './email';
import type { Order, OrderStatus } from './types';

const ORDERS = 'orders';
const PIX_MINUTES = 30;
/** Estados finais "bons" que não devem ser rebaixados por notificações atrasadas. */
const TERMINAL: OrderStatus[] = ['refunded', 'charged_back', 'flagged'];

export class CheckoutError extends Error {
  constructor(public code: string, message: string, public http = 400) { super(message); }
}

/** O id do pedido é derivado da chave de idempotência enviada pelo navegador:
 *  o mesmo envio repetido (duplo clique, rede instável) cai sempre no mesmo pedido. */
export const orderIdFor = (idempotencyKey: string) => sha256(`order:${idempotencyKey}`).slice(0, 32);

function pixExpiry(now = Date.now()) {
  const d = new Date(now + PIX_MINUTES * 60_000);
  // formato ISO com fuso de Brasília, como nos exemplos da documentação: 2026-01-10T10:10:10.000-03:00
  const br = new Date(d.getTime() - 3 * 3600_000).toISOString().replace('Z', '-03:00');
  return { iso: br, ms: d.getTime() };
}
const splitName = (n: string) => { const p = n.trim().split(/\s+/); return { first_name: p[0], last_name: p.slice(1).join(' ') || undefined }; };

export interface PixInput { method: 'pix'; idempotencyKey: string; name: string; email: string; cpf?: string }
export interface CardInput {
  method: 'card'; idempotencyKey: string; name: string; email: string;
  token: string; paymentMethodId: string; issuerId?: string; installments: number;
  identification?: { type: string; number: string };
}
export interface CheckoutResult { orderId: string; accessToken: string; status: OrderStatus; message?: string }

/** Cria (ou recupera, se repetido) o pedido e o pagamento no Mercado Pago.
 *  O valor vem SEMPRE da configuração do produto no servidor. */
export async function createCheckout(input: PixInput | CardInput): Promise<CheckoutResult> {
  const product = await getProduct();
  if (!product.salesEnabled) throw new CheckoutError('sales_closed', 'As vendas estão pausadas no momento.', 403);
  const cred = await getMpRuntime();
  if (!cred) throw new CheckoutError('not_configured', 'Pagamento indisponível no momento.', 503);

  const id = orderIdFor(input.idempotencyKey);
  const ref = db().collection(ORDERS).doc(id);
  const accessToken = randomToken();
  const now = Date.now();

  // Reserva o pedido numa transação: se já existe, não cria outro pagamento.
  const existing = await db().runTransaction(async (tx) => {
    const s = await tx.get(ref);
    if (s.exists) return s.data() as Order;
    const order: Order = {
      id, idempotencyKey: sha256(input.idempotencyKey), status: 'created', method: input.method,
      amountCents: product.priceCents, currency: 'BRL', productName: product.name,
      payerName: input.name, payerEmail: input.email.toLowerCase(), environment: cred.environment,
      tokenHashes: [sha256(accessToken)], createdAt: now, updatedAt: now,
    };
    tx.create(ref, order);
    return null;
  });
  if (existing) {
    // Repetição do mesmo envio: devolve um novo token de acompanhamento para o mesmo pedido,
    // apenas se o e-mail confere (a chave de idempotência é secreta e só o navegador do comprador a tem).
    if (existing.payerEmail !== input.email.toLowerCase()) throw new CheckoutError('conflict', 'Requisição inválida.', 409);
    await ref.update({ tokenHashes: [...existing.tokenHashes.slice(-4), sha256(accessToken)] });
    if (existing.status === 'created' && Date.now() - existing.createdAt > 60_000) await failOrder(id, 'cancelled', 'payment_not_created');
    return { orderId: id, accessToken, status: existing.status };
  }

  const amount = product.priceCents / 100;
  const notification = appUrl().startsWith('https://') ? `${appUrl()}/api/webhooks/mercadopago?source_news=webhooks` : undefined;
  const base = {
    transaction_amount: amount,
    description: product.name.slice(0, 200),
    external_reference: id,
    notification_url: notification,
    statement_descriptor: 'OLHASO3D',
    metadata: { order_id: id },
  };
  let body: Record<string, unknown>;
  let pixExp: { iso: string; ms: number } | undefined;
  if (input.method === 'pix') {
    pixExp = pixExpiry();
    body = {
      ...base, payment_method_id: 'pix', date_of_expiration: pixExp.iso,
      payer: { email: input.email, ...splitName(input.name), ...(input.cpf ? { identification: { type: 'CPF', number: input.cpf } } : {}) },
    };
  } else {
    body = {
      ...base, token: input.token, payment_method_id: input.paymentMethodId, installments: 1,
      issuer_id: input.issuerId ? Number(input.issuerId) || input.issuerId : undefined,
      capture: true, binary_mode: false, three_d_secure_mode: 'optional',
      payer: { email: input.email, ...splitName(input.name), identification: input.identification },
    };
  }

  let pay: MpPayment;
  try {
    // A chave de idempotência do Mercado Pago é o id do pedido: o MP não cria dois pagamentos para o mesmo pedido.
    pay = await mp.createPayment(cred.accessToken, body, `${id.slice(0, 8)}-${id.slice(8, 12)}-${id.slice(12, 16)}-${id.slice(16, 20)}-${id.slice(20, 32)}`);
  } catch (e) {
    log.error('falha ao criar pagamento', e instanceof MpError ? { status: e.status, body: e.body } : e);
    await failOrder(id, 'rejected', 'create_failed');
    throw new CheckoutError('payment_failed', input.method === 'pix' ? 'Não foi possível gerar o Pix. Tente novamente.' : 'Não foi possível processar o cartão. Confira os dados ou pague com Pix.', 502);
  }

  const patch: Partial<Order> = { paymentId: String(pay.id), updatedAt: Date.now() };
  if (input.method === 'pix') {
    const td = pay.point_of_interaction?.transaction_data;
    if (!td?.qr_code) {
      await failOrder(id, 'rejected', 'pix_without_qr');
      throw new CheckoutError('payment_failed', 'Não foi possível gerar o Pix. Tente novamente.', 502);
    }
    const exp = pay.date_of_expiration ? Date.parse(pay.date_of_expiration) : pixExp!.ms;
    patch.pix = { qrCode: td.qr_code, qrCodeBase64: td.qr_code_base64 || '', ticketUrl: td.ticket_url, expiresAt: exp };
  }
  if (pay.status === 'pending' && pay.status_detail === 'pending_challenge' && pay.three_ds_info?.external_resource_url && pay.three_ds_info.creq) {
    patch.challenge = { url: pay.three_ds_info.external_resource_url, creq: pay.three_ds_info.creq };
  }
  await ref.update({ ...patch, status: 'pending' });
  const status = await applyPayment(pay);
  return { orderId: id, accessToken, status, message: status === 'rejected' ? rejectMessage(pay.status_detail) : undefined };
}

async function failOrder(id: string, status: OrderStatus, detail: string) {
  await db().collection(ORDERS).doc(id).update({ status, statusDetail: detail, updatedAt: Date.now() });
}

/** Aplica um pagamento consultado NA API do Mercado Pago ao pedido correspondente.
 *  Idempotente: pode ser chamado várias vezes (webhook, consulta, reconciliação). */
export async function applyPayment(pay: MpPayment): Promise<OrderStatus> {
  const id = pay.external_reference;
  if (!id || !/^[a-f0-9]{32}$/.test(id)) { log.warn('pagamento sem referência válida', { id: pay.id }); return 'pending'; }
  const ref = db().collection(ORDERS).doc(id);
  const result = await db().runTransaction(async (tx) => {
    const s = await tx.get(ref);
    if (!s.exists) return { status: 'pending' as OrderStatus, deliver: false };
    const o = s.data() as Order;
    // O pagamento precisa ser o mesmo do pedido (ou o pedido ainda não ter registrado o id).
    if (o.paymentId && o.paymentId !== String(pay.id)) {
      // Outro pagamento com a mesma referência: só aceitamos se ele foi aprovado e o atual não.
      if (pay.status !== 'approved' || o.status === 'approved') return { status: o.status, deliver: false };
    }
    let next = mapStatus(pay.status, pay.status_detail);
    const expected = o.amountCents / 100;
    if (next === 'approved' && (Math.abs(Number(pay.transaction_amount) - expected) > 0.001 || pay.currency_id !== 'BRL')) {
      next = 'flagged';
      log.error('valor divergente: pedido bloqueado', { order: id, pago: pay.transaction_amount, esperado: expected });
    }
    // Pedidos bloqueados, estornados ou contestados só mudam por ação manual.
    if (TERMINAL.includes(o.status)) return { status: o.status, deliver: false };
    // Não rebaixa um aprovado por notificação fora de ordem; só estorno/contestação mudam um aprovado.
    if (o.status === 'approved' && next !== 'refunded' && next !== 'charged_back') return { status: o.status, deliver: false };
    if (o.status === next && o.statusDetail === pay.status_detail) return { status: o.status, deliver: false };
    const patch: Partial<Order> = { status: next, statusDetail: pay.status_detail, paymentId: String(pay.id), updatedAt: Date.now() };
    if (next === 'flagged') patch.flagReason = 'amount_mismatch';
    if (next !== 'pending') patch.challenge = undefined;
    let deliver = false;
    if (next === 'approved' && !o.approvedAt) { patch.approvedAt = Date.now(); deliver = !o.deliveredAt; if (deliver) patch.deliveredAt = Date.now(); }
    tx.update(ref, Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, v === undefined ? FieldValue.delete() : v])));
    return { status: next, deliver };
  });
  if (result.deliver) {
    // E-mail fora da transação (nunca reenvia automaticamente: deliveredAt foi marcado na transação).
    await deliverByEmail(id).catch((e) => log.error('falha ao enviar e-mail de acesso', e));
  }
  return result.status;
}

/** Gera um novo link de acesso e envia por e-mail (também usado pelo botão "reenviar" do painel). */
export async function deliverByEmail(id: string): Promise<{ sent: boolean; reason?: string }> {
  const ref = db().collection(ORDERS).doc(id);
  const o = (await ref.get()).data() as Order | undefined;
  if (!o || o.status !== 'approved') return { sent: false, reason: 'not_approved' };
  const token = randomToken();
  await ref.update({ tokenHashes: [...o.tokenHashes.slice(-4), sha256(token)] });
  const link = `${appUrl()}/pedido/${id}#t=${token}`;
  const r = await sendAccessEmail({ to: o.payerEmail, name: o.payerName, link, product: o.productName });
  if (r.sent) await ref.update({ emailSentAt: Date.now() });
  return r;
}

export async function getOrder(id: string): Promise<Order | null> {
  if (!/^[a-f0-9]{32}$/.test(id)) return null;
  const s = await db().collection(ORDERS).doc(id).get();
  return s.exists ? (s.data() as Order) : null;
}
export function tokenMatches(o: Order, token: string | null | undefined): boolean {
  if (!token || token.length < 20 || token.length > 100) return false;
  const h = sha256(token);
  return o.tokenHashes.includes(h);
}

/** Consulta o Mercado Pago para atualizar um pedido pendente (usado no acompanhamento e na reconciliação). */
export async function reconcileOrder(o: Order): Promise<OrderStatus> {
  if (!['pending', 'created'].includes(o.status)) return o.status;
  const cred = await getMpRuntime();
  if (!cred) return o.status;
  try {
    let pay: MpPayment | undefined;
    if (o.paymentId) pay = await mp.getPayment(cred.accessToken, o.paymentId);
    else pay = (await mp.searchByReference(cred.accessToken, o.id)).results?.[0];
    if (pay) {
      const st = await applyPayment(pay);
      if (st === 'pending' && o.pix && Date.now() > o.pix.expiresAt + 10 * 60_000) { await failOrder(o.id, 'expired', 'pix_expired'); return 'expired'; }
      return st;
    }
    if (Date.now() - o.createdAt > 15 * 60_000) { await failOrder(o.id, 'cancelled', 'payment_not_found'); return 'cancelled'; }
  } catch (e) {
    log.warn('reconciliação falhou', e instanceof MpError ? { status: e.status } : e);
  }
  return o.status;
}

/** Reconciliação em lote dos pedidos pendentes (cron diário e botão no painel). */
export async function reconcilePending(limit = 100) {
  const snap = await db().collection(ORDERS).where('status', 'in', ['pending', 'created']).limit(limit).get();
  let changed = 0;
  for (const d of snap.docs) { const o = d.data() as Order; if ((await reconcileOrder(o)) !== o.status) changed++; }
  return { checked: snap.size, changed };
}

/** Dados que o comprador vê na página do pedido (sem dados internos). */
export function publicOrder(o: Order, supportContact: string) {
  return {
    id: o.id, status: o.status, method: o.method, amountCents: o.amountCents, productName: o.productName,
    pix: o.status === 'pending' && o.pix ? o.pix : undefined,
    challenge: o.status === 'pending' ? o.challenge : undefined,
    message: o.status === 'rejected' ? rejectMessage(o.statusDetail) : undefined,
    createdAt: o.createdAt, approvedAt: o.approvedAt, supportContact,
  };
}
