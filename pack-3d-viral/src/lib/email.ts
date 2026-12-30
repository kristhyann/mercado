import 'server-only';
import { env } from './env';
import { log } from './log';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** Envia o e-mail de acesso pelo Resend (https://resend.com), se RESEND_API_KEY e EMAIL_FROM estiverem configurados. */
export async function sendAccessEmail(p: { to: string; name: string; link: string; product: string }): Promise<{ sent: boolean; reason?: string }> {
  const key = env('RESEND_API_KEY'), from = env('EMAIL_FROM');
  if (!key || !from) { log.warn('e-mail não configurado: acesso disponível só pela página do pedido'); return { sent: false, reason: 'email_not_configured' }; }
  const html = `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px;background:#0f0b22;color:#fff;border-radius:16px">
<h1 style="color:#ffd23f;margin:0 0 12px">Pagamento aprovado! 🎉</h1>
<p>Olá, ${esc(p.name.split(' ')[0])}! Seu <b>${esc(p.product)}</b> já está liberado.</p>
<p><a href="${esc(p.link)}" style="display:inline-block;background:#22c55e;color:#fff;padding:14px 22px;border-radius:12px;text-decoration:none;font-weight:bold">Acessar meu pack</a></p>
<p style="font-size:12px;color:#bbb">Este link é pessoal. Não compartilhe.</p></div>`;
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: [p.to], subject: `Seu acesso: ${p.product}`, html }),
      signal: AbortSignal.timeout(15000),
    });
    if (!r.ok) { log.error('Resend recusou o envio', { status: r.status }); return { sent: false, reason: `http_${r.status}` }; }
    return { sent: true };
  } catch (e) { log.error('falha no envio de e-mail', e); return { sent: false, reason: 'network' }; }
}
