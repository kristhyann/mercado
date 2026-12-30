import type { NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { getMpMasked, saveMp } from '@/lib/config';
import { fail, json, readJson } from '@/lib/http';
import { mpSchema } from '@/lib/validation';
import { audit } from '@/lib/audit';
import { appUrl } from '@/lib/env';

export const dynamic = 'force-dynamic';
export async function GET(req: NextRequest) {
  const a = await requireAdmin(req); if (a instanceof Response) return a;
  return json({ ...(await getMpMasked()), webhookUrl: `${appUrl()}/api/webhooks/mercadopago` });
}
export async function PUT(req: NextRequest) {
  const a = await requireAdmin(req); if (a instanceof Response) return a;
  let body: unknown; try { body = await readJson(req, 5000); } catch { return fail(400, 'json_invalido'); }
  const p = mpSchema.safeParse(body);
  if (!p.success) return fail(400, 'dados_invalidos', { message: p.error.issues[0]?.message });
  const d = p.data;
  const tokenEnv = d.accessToken?.startsWith('TEST-') ? 'test' : undefined;
  if (d.environment === 'production' && tokenEnv === 'test') return fail(400, 'dados_invalidos', { message: 'Token de teste (TEST-) não pode ser usado em produção.' });
  await saveMp(d);
  await audit(a, 'update_mercadopago', { environment: d.environment, publicKey: !!d.publicKey, accessToken: !!d.accessToken, webhookSecret: !!d.webhookSecret });
  return json({ ok: true });
}
