import type { NextRequest } from 'next/server';
import { adminAuth } from '@/lib/firebase-admin';
import { SESSION_COOKIE, SESSION_DAYS } from '@/lib/auth';
import { clientIp, fail, json, readJson, sameOrigin } from '@/lib/http';
import { rateLimit } from '@/lib/ratelimit';
import { audit } from '@/lib/audit';

export const dynamic = 'force-dynamic';
/** Troca o ID token do Firebase (login recente) por um cookie de sessão httpOnly. */
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return fail(403, 'origem_invalida');
  if (!(await rateLimit('admin-login', clientIp(req), 10, 900))) return fail(429, 'muitas_tentativas');
  let idToken = '';
  try { idToken = String(((await readJson(req, 5000)) as { idToken?: string }).idToken || ''); } catch { return fail(400, 'json_invalido'); }
  try {
    const t = await adminAuth().verifyIdToken(idToken, true);
    if (t.admin !== true) return fail(403, 'sem_permissao');
    if (Date.now() / 1000 - t.auth_time > 5 * 60) return fail(401, 'login_expirado');
    const cookie = await adminAuth().createSessionCookie(idToken, { expiresIn: SESSION_DAYS * 86400_000 });
    await audit({ uid: t.uid, email: t.email }, 'login');
    const res = json({ ok: true });
    res.cookies.set(SESSION_COOKIE, cookie, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict', path: '/', maxAge: SESSION_DAYS * 86400 });
    return res;
  } catch { return fail(401, 'token_invalido'); }
}
export async function DELETE(req: NextRequest) {
  if (!sameOrigin(req)) return fail(403, 'origem_invalida');
  const c = req.cookies.get(SESSION_COOKIE)?.value;
  if (c) { try { const t = await adminAuth().verifySessionCookie(c); await adminAuth().revokeRefreshTokens(t.uid); } catch { /* sessão já inválida */ } }
  const res = json({ ok: true });
  res.cookies.set(SESSION_COOKIE, '', { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict', path: '/', maxAge: 0 });
  return res;
}
