import type { NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { db } from '@/lib/firebase-admin';
import { json } from '@/lib/http';

export const dynamic = 'force-dynamic';
export async function GET(req: NextRequest) {
  const a = await requireAdmin(req); if (a instanceof Response) return a;
  const s = await db().collection('audit').orderBy('at', 'desc').limit(100).get();
  return json(s.docs.map((d) => ({ id: d.id, ...d.data() })));
}
