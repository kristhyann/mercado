import type { NextRequest } from 'next/server';
import { AggregateField } from 'firebase-admin/firestore';
import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/firebase-admin';
import { json } from '@/lib/http';

export const dynamic = 'force-dynamic';
/** Início do dia/mês no fuso de Brasília (UTC-3). */
function brStart(kind: 'day' | 'month') {
  const now = new Date(Date.now() - 3 * 3600_000);
  const d = kind === 'day' ? Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) : Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);
  return d + 3 * 3600_000;
}
export async function GET(req: NextRequest) {
  const a = await requireAdmin(req); if (a instanceof Response) return a;
  const o = db().collection('orders');
  const sumCount = (q: FirebaseFirestore.Query) => q.aggregate({ n: AggregateField.count(), total: AggregateField.sum('amountCents') }).get().then((s) => s.data());
  const [approved, pending, cancelled, expired, rejected, day, month] = await Promise.all([
    sumCount(o.where('status', '==', 'approved')),
    o.where('status', '==', 'pending').count().get(),
    o.where('status', '==', 'cancelled').count().get(),
    o.where('status', '==', 'expired').count().get(),
    o.where('status', '==', 'rejected').count().get(),
    sumCount(o.where('status', '==', 'approved').where('approvedAt', '>=', brStart('day'))),
    sumCount(o.where('status', '==', 'approved').where('approvedAt', '>=', brStart('month'))),
  ]);
  return json({
    approved: approved.n, grossCents: approved.total || 0,
    pending: pending.data().count, cancelled: cancelled.data().count + expired.data().count, rejected: rejected.data().count,
    today: { n: day.n, cents: day.total || 0 }, month: { n: month.n, cents: month.total || 0 },
  });
}
