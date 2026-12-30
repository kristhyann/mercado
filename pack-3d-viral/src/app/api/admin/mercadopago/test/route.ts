import type { NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { getMpRuntime, setMpTest } from '@/lib/config';
import { mp, MpError } from '@/lib/mercadopago';
import { json } from '@/lib/http';
import { audit } from '@/lib/audit';

export const dynamic = 'force-dynamic';
/** Testa o Access Token consultando a conta no Mercado Pago. */
export async function POST(req: NextRequest) {
  const a = await requireAdmin(req); if (a instanceof Response) return a;
  const c = await getMpRuntime();
  let result: { ok: boolean; message: string };
  if (!c) result = { ok: false, message: 'Informe a Public Key e o Access Token.' };
  else {
    try {
      const me = await mp.me(c.accessToken);
      const warn = !c.webhookSecret ? ' Falta o segredo do webhook.' : '';
      result = { ok: true, message: `Conectado à conta ${me.nickname || me.id} (${me.site_id || 'MP'}).${warn}` };
    } catch (e) {
      result = { ok: false, message: e instanceof MpError && (e.status === 401 || e.status === 403) ? 'Access Token inválido ou sem permissão.' : 'Não foi possível falar com o Mercado Pago.' };
    }
  }
  await setMpTest(result);
  await audit(a, 'test_mercadopago', { ok: result.ok });
  return json(result);
}
