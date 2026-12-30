import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import { appUrl } from './env';

export const json = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
export const fail = (status: number, error: string, extra: Record<string, unknown> = {}) => json({ error, ...extra }, status);

export function clientIp(req: NextRequest): string {
  return (req.headers.get('x-real-ip') || req.headers.get('x-forwarded-for')?.split(',')[0] || 'unknown').trim();
}
/** Proteção contra CSRF: requisições que alteram dados precisam vir do próprio site. */
export function sameOrigin(req: NextRequest): boolean {
  const origin = req.headers.get('origin');
  if (!origin) return false;
  const allowed = new Set([appUrl(), `${req.nextUrl.protocol}//${req.headers.get('host')}`]);
  return allowed.has(origin.replace(/\/+$/, ''));
}
/** Lê JSON com limite de tamanho. */
export async function readJson(req: NextRequest, maxBytes = 20_000): Promise<unknown> {
  const t = await req.text();
  if (t.length > maxBytes) throw new Error('payload_too_large');
  return JSON.parse(t);
}
