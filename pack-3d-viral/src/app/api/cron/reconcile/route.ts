import type { NextRequest } from 'next/server';
import { reconcilePending } from '@/lib/orders';
import { fail, json } from '@/lib/http';
import { safeEqual } from '@/lib/crypto';
import { env } from '@/lib/env';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;
/** Chamado pela Vercel Cron (Authorization: Bearer CRON_SECRET). */
export async function GET(req: NextRequest) {
  const secret = env('CRON_SECRET');
  const got = req.headers.get('authorization') || '';
  if (!secret || !safeEqual(got, `Bearer ${secret}`)) return fail(401, 'nao_autorizado');
  return json(await reconcilePending(200));
}
