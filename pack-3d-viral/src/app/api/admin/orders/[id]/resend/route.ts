import type { NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { deliverByEmail } from '@/lib/orders';
import { fail, json } from '@/lib/http';
import { audit } from '@/lib/audit';

export const dynamic = 'force-dynamic';
export async function POST(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const a = await requireAdmin(req); if (a instanceof Response) return a;
  const { id } = await ctx.params;
  if (!/^[a-f0-9]{32}$/.test(id)) return fail(400, 'id_invalido');
  const r = await deliverByEmail(id);
  await audit(a, 'resend_access', { order: id, sent: r.sent, reason: r.reason });
  return r.sent ? json({ ok: true }) : fail(400, r.reason || 'falhou', { message: r.reason === 'email_not_configured' ? 'Serviço de e-mail não configurado (RESEND_API_KEY / EMAIL_FROM).' : r.reason === 'not_approved' ? 'Só pedidos aprovados recebem acesso.' : 'O envio falhou. Tente de novo.' });
}
