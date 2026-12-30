import { getMpRuntime, getProduct } from '@/lib/config';
import { json } from '@/lib/http';
import { log } from '@/lib/log';

export const dynamic = 'force-dynamic';
/** Dados públicos para a página e o checkout. Nunca inclui segredos nem o link de entrega. */
export async function GET() {
  try {
    const [p, mp] = await Promise.all([getProduct(), getMpRuntime()]);
    return json({
      name: p.name, priceCents: p.priceCents, description: p.description, supportContact: p.supportContact,
      salesEnabled: p.salesEnabled && !!mp, publicKey: mp?.publicKey || null,
      demoVideos: p.demoVideos.filter((v) => v.enabled).map(({ id, title, src, poster }) => ({ id, title, src, poster })),
    });
  } catch (e) {
    log.error('config pública', e);
    return json({ error: 'indisponivel' }, 503);
  }
}
