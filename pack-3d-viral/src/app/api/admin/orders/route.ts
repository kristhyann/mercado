import type { NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/firebase-admin';
import { fail, json } from '@/lib/http';
import type { Order } from '@/lib/types';

export const dynamic = 'force-dynamic';
const STATUSES = ['created', 'pending', 'approved', 'rejected', 'cancelled', 'expired', 'refunded', 'charged_back', 'flagged'];
const row = (o: Order) => ({
  id: o.id, name: o.payerName, email: o.payerEmail, amountCents: o.amountCents, createdAt: o.createdAt, approvedAt: o.approvedAt || null,
  method: o.method, status: o.status, statusDetail: o.statusDetail || '', paymentId: o.paymentId || '', environment: o.environment,
  emailSentAt: o.emailSentAt || null, accessCount: o.accessCount || 0,
});
/** CSV seguro contra injeção de fórmulas no Excel. */
const cell = (v: unknown) => { let s = v == null ? '' : String(v); if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; return `"${s.replace(/"/g, '""')}"`; };

export async function GET(req: NextRequest) {
  const a = await requireAdmin(req); if (a instanceof Response) return a;
  const sp = req.nextUrl.searchParams;
  const email = (sp.get('email') || '').trim().toLowerCase();
  const status = sp.get('status') || '';
  const from = sp.get('from') ? Date.parse(sp.get('from')! + 'T00:00:00-03:00') : NaN;
  const to = sp.get('to') ? Date.parse(sp.get('to')! + 'T23:59:59.999-03:00') : NaN;
  const csv = sp.get('format') === 'csv';
  const size = csv ? 5000 : Math.min(Number(sp.get('size')) || 25, 100);
  const after = sp.get('after');
  if (status && !STATUSES.includes(status)) return fail(400, 'status_invalido');
  if (email.length > 120) return fail(400, 'email_invalido');

  let q: FirebaseFirestore.Query = db().collection('orders');
  if (email) q = q.where('payerEmail', '==', email);
  if (status) q = q.where('status', '==', status);
  if (!isNaN(from)) q = q.where('createdAt', '>=', from);
  if (!isNaN(to)) q = q.where('createdAt', '<=', to);
  q = q.orderBy('createdAt', 'desc');
  if (after && /^\d+$/.test(after)) q = q.startAfter(Number(after));
  const snap = await q.limit(size + 1).get();
  const rows = snap.docs.slice(0, size).map((d) => row(d.data() as Order));
  if (csv) {
    const head = ['Nome', 'E-mail', 'Valor (R$)', 'Data/hora (Brasília)', 'Método', 'Status', 'Detalhe', 'ID transação', 'Pedido', 'Ambiente'];
    const fmt = (ms: number) => new Date(ms).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
    const lines = rows.map((r) => [r.name, r.email, (r.amountCents / 100).toFixed(2).replace('.', ','), fmt(r.createdAt), r.method === 'pix' ? 'Pix' : 'Cartão', r.status, r.statusDetail, r.paymentId, r.id, r.environment].map(cell).join(';'));
    return new Response('\ufeff' + [head.map(cell).join(';'), ...lines].join('\r\n'), {
      headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="compras-${new Date().toISOString().slice(0, 10)}.csv"`, 'Cache-Control': 'no-store' },
    });
  }
  return json({ rows, next: snap.docs.length > size ? String(rows[rows.length - 1].createdAt) : null });
}
