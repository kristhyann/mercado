import type { NextRequest } from 'next/server';
import { requireAdmin } from '@/lib/auth';
import { getProduct, saveProduct, getMpRuntime } from '@/lib/config';
import { fail, json, readJson } from '@/lib/http';
import { productSchema } from '@/lib/validation';
import { audit } from '@/lib/audit';

export const dynamic = 'force-dynamic';
export async function GET(req: NextRequest) {
  const a = await requireAdmin(req); if (a instanceof Response) return a;
  return json(await getProduct());
}
export async function PUT(req: NextRequest) {
  const a = await requireAdmin(req); if (a instanceof Response) return a;
  let body: unknown; try { body = await readJson(req, 50000); } catch { return fail(400, 'json_invalido'); }
  const p = productSchema.safeParse(body);
  if (!p.success) return fail(400, 'dados_invalidos', { message: p.error.issues[0]?.message });
  if (p.data.salesEnabled && !(await getMpRuntime())) return fail(400, 'dados_invalidos', { message: 'Configure o Mercado Pago antes de abrir as vendas.' });
  const before = await getProduct();
  await saveProduct(p.data);
  const changed = (Object.keys(p.data) as (keyof typeof p.data)[]).filter((k) => JSON.stringify(before[k]) !== JSON.stringify(p.data[k]));
  await audit(a, 'update_product', { changed, priceCents: p.data.priceCents, salesEnabled: p.data.salesEnabled });
  return json({ ok: true });
}
