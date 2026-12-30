import http from 'node:http';
import type { AddressInfo } from 'node:net';

/** Servidor que imita a API do Mercado Pago (somente para testes). */
export interface MockPayment { id: number; status: string; status_detail: string; transaction_amount: number; currency_id: string; external_reference: string; payment_method_id: string; date_of_expiration?: string; point_of_interaction?: unknown; three_ds_info?: unknown }
export function startMpMock() {
  const payments = new Map<number, MockPayment>();
  const byIdem = new Map<string, number>();
  const calls: { method: string; path: string; idem?: string; auth?: string; body?: Record<string, unknown> }[] = [];
  let seq = 1000;
  const srv = http.createServer(async (req, res) => {
    let raw = ''; for await (const c of req) raw += c;
    const body = raw ? JSON.parse(raw) : undefined;
    const url = new URL(req.url!, 'http://x');
    const idem = req.headers['x-idempotency-key'] as string | undefined;
    calls.push({ method: req.method!, path: url.pathname, idem, auth: req.headers.authorization, body });
    const send = (code: number, b: unknown) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(b)); };
    if (req.headers.authorization !== 'Bearer TEST-1111111111-token-valido') return send(401, { message: 'invalid access token' });
    if (req.method === 'GET' && url.pathname === '/users/me') return send(200, { id: 42, nickname: 'VENDEDOR_TESTE', site_id: 'MLB' });
    if (req.method === 'POST' && url.pathname === '/v1/payments') {
      if (!idem) return send(400, { message: "Header X-Idempotency-Key can't be null", code: 4292 });
      if (byIdem.has(idem)) return send(201, payments.get(byIdem.get(idem)!));
      const id = ++seq;
      const p: MockPayment = { id, status: 'pending', status_detail: 'pending_waiting_transfer', transaction_amount: body.transaction_amount, currency_id: 'BRL', external_reference: body.external_reference, payment_method_id: body.payment_method_id };
      if (body.payment_method_id === 'pix') {
        p.date_of_expiration = body.date_of_expiration;
        p.point_of_interaction = { type: 'PIX', transaction_data: { qr_code: `00020126580014br.gov.bcb.pix0136teste-${id}5204000053039865406${body.transaction_amount}`, qr_code_base64: 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', ticket_url: 'https://www.mercadopago.com.br/payments/x/ticket' } };
      } else if (body.token === 'tok-aprovado-1234') { p.status = 'approved'; p.status_detail = 'accredited'; }
      else if (body.token === 'tok-recusado-1234') { p.status = 'rejected'; p.status_detail = 'cc_rejected_insufficient_amount'; }
      else if (body.token === 'tok-desafio-1234') { p.status = 'pending'; p.status_detail = 'pending_challenge'; p.three_ds_info = { external_resource_url: 'https://acs.teste/challenge', creq: 'creq-abc' }; }
      else { p.status = 'in_process'; p.status_detail = 'pending_review_manual'; }
      payments.set(id, p); byIdem.set(idem, id);
      return send(201, p);
    }
    const m = url.pathname.match(/^\/v1\/payments\/(\d+)$/);
    if (req.method === 'GET' && m) { const p = payments.get(Number(m[1])); return p ? send(200, p) : send(404, { message: 'not found' }); }
    if (req.method === 'GET' && url.pathname === '/v1/payments/search') {
      const ref = url.searchParams.get('external_reference');
      return send(200, { paging: { total: 0 }, results: [...payments.values()].filter((p) => p.external_reference === ref).reverse() });
    }
    send(404, { message: 'rota desconhecida no mock' });
  });
  return new Promise<{ url: string; payments: typeof payments; calls: typeof calls; set: (id: number, patch: Partial<MockPayment>) => void; close: () => Promise<void> }>((resolve) => {
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address() as AddressInfo;
      resolve({ url: `http://127.0.0.1:${port}`, payments, calls, set: (id, patch) => Object.assign(payments.get(id)!, patch), close: () => new Promise((r) => srv.close(() => r())) });
    });
  });
}
