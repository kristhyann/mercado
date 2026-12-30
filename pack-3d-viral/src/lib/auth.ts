import 'server-only';
import { cookies } from 'next/headers';
import type { NextRequest } from 'next/server';
import { adminAuth } from './firebase-admin';
import { fail, sameOrigin } from './http';

export const SESSION_COOKIE = '__session';
export const SESSION_DAYS = 5;
export interface Admin { uid: string; email?: string }

/** Valida o cookie de sessão no Firebase (inclui revogação) e exige a permissão admin. */
export async function verifyAdminCookie(cookie: string | undefined): Promise<Admin | null> {
  if (!cookie) return null;
  try {
    const t = await adminAuth().verifySessionCookie(cookie, true);
    if (t.admin !== true) return null;
    return { uid: t.uid, email: t.email };
  } catch { return null; }
}
export async function currentAdmin(): Promise<Admin | null> {
  return verifyAdminCookie((await cookies()).get(SESSION_COOKIE)?.value);
}
/** Para rotas /api/admin: autenticação + mesma origem em métodos que alteram dados. */
export async function requireAdmin(req: NextRequest): Promise<Admin | Response> {
  if (req.method !== 'GET' && req.method !== 'HEAD' && !sameOrigin(req)) return fail(403, 'origem_invalida');
  const a = await verifyAdminCookie(req.cookies.get(SESSION_COOKIE)?.value);
  return a ?? fail(401, 'nao_autorizado');
}
