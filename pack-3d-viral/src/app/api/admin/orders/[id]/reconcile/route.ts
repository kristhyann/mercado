import type { NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { getOrder, reconcileOrder } from '@/lib/orders';
import { fail, json } from '@/lib/http';
import { audit } from '@/lib/audit';

export const dynamic = 'force-dynamic';
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const a = await requireAdmin(req); if (a instanceof Response) return a;
  const { id } = await ctx.params;
  const o = await getOrder(id);
  if (!o) return fail(404, 'nao_encontrado');
  const status = await reconcileOrder({ ...o, updatedAt: 0 });
  await audit(a, 'reconcile_order', { order: id, status });
  return json({ status });
}
