import type { NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { reconcilePending } from '@/lib/orders';
import { json } from '@/lib/http';
import { audit } from '@/lib/audit';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;
export async function POST(req: NextRequest) {
  const a = await requireAdmin(req); if (a instanceof Response) return a;
  const r = await reconcilePending(100);
  await audit(a, 'reconcile_all', r);
  return json(r);
}
