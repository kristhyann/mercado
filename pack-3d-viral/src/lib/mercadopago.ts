import 'server-only';
import { MP_API_BASE } from './env';

/** Subconjunto do objeto Payment da API do Mercado Pago que o sistema usa. */
export interface MpPayment {
  id: number | string;
  status: string;
  status_detail?: string;
  transaction_amount: number;
  currency_id: string;
  external_reference?: string;
  payment_method_id?: string;
  payment_type_id?: string;
  live_mode?: boolean;
  date_of_expiration?: string | null;
  point_of_interaction?: { transaction_data?: { qr_code?: string; qr_code_base64?: string; ticket_url?: string } };
  three_ds_info?: { external_resource_url?: string; creq?: string };
}
export class MpError extends Error {
  constructor(public status: number, public body: unknown) { super(`Mercado Pago HTTP ${status}`); }
}
async function call<T>(token: string, path: string, init: RequestInit & { idempotencyKey?: string } = {}): Promise<T> {
  const headers: Record<string, string> = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
  if (init.idempotencyKey) headers['X-Idempotency-Key'] = init.idempotencyKey;
  const r = await fetch(`${MP_API_BASE()}${path}`, { ...init, headers, cache: 'no-store', signal: AbortSignal.timeout(20000) });
  const text = await r.text();
  let body: unknown = text;
  try { body = JSON.parse(text); } catch { /* corpo não-JSON */ }
  if (!r.ok) throw new MpError(r.status, body);
  return body as T;
}
export const mp = {
  createPayment: (token: string, body: unknown, idempotencyKey: string) =>
    call<MpPayment>(token, '/v1/payments', { method: 'POST', body: JSON.stringify(body), idempotencyKey }),
  getPayment: (token: string, id: string) => call<MpPayment>(token, `/v1/payments/${encodeURIComponent(id)}`),
  searchByReference: (token: string, ref: string) =>
    call<{ results: MpPayment[] }>(token, `/v1/payments/search?external_reference=${encodeURIComponent(ref)}&sort=date_created&criteria=desc`),
  /** Confere se o Access Token é válido. */
  me: (token: string) => call<{ id: number; nickname?: string; site_id?: string }>(token, '/users/me'),
};

/** Converte o status do Mercado Pago no status interno do pedido. */
export function mapStatus(s: string, detail?: string): import('./types').OrderStatus {
  switch (s) {
    case 'approved': return 'approved';
    case 'pending': case 'in_process': case 'authorized': case 'in_mediation': return 'pending';
    case 'rejected': return 'rejected';
    case 'cancelled': return detail === 'expired' ? 'expired' : 'cancelled';
    case 'refunded': return 'refunded';
    case 'charged_back': return 'charged_back';
    default: return 'pending';
  }
}
/** Mensagem amigável para recusas de cartão. */
export function rejectMessage(detail?: string): string {
  const m: Record<string, string> = {
    cc_rejected_bad_filled_card_number: 'Confira o número do cartão.',
    cc_rejected_bad_filled_date: 'Confira a data de validade.',
    cc_rejected_bad_filled_security_code: 'Confira o código de segurança.',
    cc_rejected_bad_filled_other: 'Confira os dados do cartão.',
    cc_rejected_insufficient_amount: 'Saldo ou limite insuficiente.',
    cc_rejected_call_for_authorize: 'Autorize o pagamento com o banco emissor do cartão.',
    cc_rejected_card_disabled: 'Ative o cartão com o banco emissor.',
    cc_rejected_duplicated_payment: 'Pagamento duplicado: você já fez um pagamento com este valor.',
    cc_rejected_high_risk: 'Pagamento recusado. Tente outro cartão ou pague com Pix.',
    cc_rejected_3ds_challenge: 'A autenticação do cartão não foi concluída.',
    cc_rejected_max_attempts: 'Limite de tentativas atingido. Use outro cartão ou Pix.',
  };
  return (detail && m[detail]) || 'Pagamento recusado. Tente outro cartão ou pague com Pix.';
}
