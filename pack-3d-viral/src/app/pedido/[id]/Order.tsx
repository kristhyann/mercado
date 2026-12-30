'use client';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Logo } from '@/components/Logo';
import { brl } from '@/lib/format';

interface PublicOrder {
  id: string; status: string; method: 'pix' | 'card'; amountCents: number; productName: string;
  pix?: { qrCode: string; qrCodeBase64: string; ticketUrl?: string; expiresAt: number };
  challenge?: { url: string; creq: string }; message?: string; supportContact: string;
}

export default function Order({ id }: { id: string }) {
  const [token, setToken] = useState<string | null>(null);
  const [order, setOrder] = useState<PublicOrder | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [copied, setCopied] = useState(false);
  const [opening, setOpening] = useState(false);
  const [accessError, setAccessError] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // O token vem no #hash (não vai para o servidor nem para logs) e fica salvo neste navegador.
  useEffect(() => {
    const m = window.location.hash.match(/t=([\w-]{20,100})/);
    let t = m?.[1] || null;
    try { if (t) localStorage.setItem(`pack3d:order:${id}`, t); else t = localStorage.getItem(`pack3d:order:${id}`); } catch { /* modo privado */ }
    if (m) history.replaceState(null, '', window.location.pathname);
    if (!t) setNotFound(true); else setToken(t);
  }, [id]);

  const poll = useCallback(async () => {
    if (!token) return;
    try {
      const r = await fetch(`/api/orders/${id}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }), cache: 'no-store' });
      if (r.status === 404) { setNotFound(true); return; }
      if (r.ok) {
        const o = (await r.json()) as PublicOrder; setOrder(o);
        if (o.status === 'pending' || o.status === 'created') timer.current = setTimeout(poll, 4000);
        return;
      }
    } catch { /* rede instável: tenta de novo */ }
    timer.current = setTimeout(poll, 6000);
  }, [id, token]);
  useEffect(() => { poll(); return () => clearTimeout(timer.current); }, [poll]);
  useEffect(() => { const i = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(i); }, []);

  const openAccess = async () => {
    setOpening(true); setAccessError('');
    try {
      const r = await fetch(`/api/orders/${id}/access`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.url) throw new Error(j.message || 'Não foi possível abrir o acesso agora.');
      window.location.href = j.url;
    } catch (e) { setAccessError((e as Error).message); setOpening(false); }
  };
  const copy = async () => { if (!order?.pix) return; try { await navigator.clipboard.writeText(order.pix.qrCode); setCopied(true); setTimeout(() => setCopied(false), 2500); } catch { /* sem permissão */ } };

  const exp = order?.pix ? Math.max(0, order.pix.expiresAt - now) : 0;
  const expired = order?.status === 'expired' || (order?.status === 'pending' && order.pix && exp === 0);
  const failed = !!order && (!!expired || ['rejected', 'cancelled'].includes(order.status));
  const mmss = `${String(Math.floor(exp / 60000)).padStart(2, '0')}:${String(Math.floor((exp % 60000) / 1000)).padStart(2, '0')}`;

  return (
    <div className="min-h-screen bg-gradient-to-b from-night to-ink px-4 py-6">
      <div className="mx-auto max-w-lg">
        <div className="mb-6 flex items-center justify-between"><Link href="/" aria-label="Página inicial"><Logo /></Link><span className="text-xs text-white/50">Pedido {id.slice(0, 8)}</span></div>
        <div className="card-glass rounded-3xl p-5 text-center sm:p-7" aria-live="polite">
          {notFound && <><h1 className="font-display text-2xl font-extrabold">Pedido não encontrado</h1><p className="mt-2 text-white/70">Abra o link enviado para o seu e-mail ou use o mesmo navegador da compra.</p><Link href="/" className="mt-6 inline-block text-sun underline">Voltar</Link></>}
          {!notFound && !order && <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-white/20 border-t-sun" aria-label="Carregando" />}

          {order?.status === 'approved' && (
            <>
              <div className="text-6xl" aria-hidden>🎉</div>
              <h1 className="mt-2 font-display text-3xl font-extrabold text-lime">Pagamento aprovado!</h1>
              <p className="mt-2 text-white/80">Seu <b>{order.productName}</b> está liberado.</p>
              <button type="button" onClick={openAccess} disabled={opening} className="btn-buy mt-6 w-full py-4 text-lg disabled:opacity-60">{opening ? 'Abrindo…' : 'ACESSAR MEU PACK'}</button>
              {accessError && <p role="alert" className="mt-3 text-sm text-red-200">{accessError}</p>}
              <p className="mt-4 text-xs text-white/55">Guarde este link: ele fica salvo neste navegador. Se o e-mail estiver ativo, você também recebe o acesso por lá. Suporte: {order.supportContact}</p>
            </>
          )}

          {order?.status === 'pending' && order.challenge && <Challenge c={order.challenge} />}

          {order?.status === 'pending' && order.pix && !expired && (
            <>
              <h1 className="font-display text-2xl font-extrabold">Pague com Pix</h1>
              <p className="mt-1 text-white/70">{brl(order.amountCents)} · o código expira em <b className="tabular-nums text-sun">{mmss}</b></p>
              {order.pix.qrCodeBase64 && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`data:image/png;base64,${order.pix.qrCodeBase64}`} alt="QR Code do Pix" width={240} height={240} className="mx-auto mt-5 rounded-2xl bg-white p-3" />
              )}
              <label className="mt-5 block text-left text-xs text-white/60" htmlFor="pix-code">Pix copia e cola</label>
              <textarea id="pix-code" readOnly value={order.pix.qrCode} rows={3} className="mt-1 w-full resize-none rounded-xl border border-white/15 bg-black/30 p-3 font-mono text-xs" onFocus={(e) => e.currentTarget.select()} />
              <button type="button" onClick={copy} className="btn-buy mt-3 w-full py-3.5">{copied ? '✔ Código copiado!' : 'Copiar código Pix'}</button>
              <ol className="mt-5 grid gap-1 text-left text-sm text-white/70"><li>1. Abra o app do seu banco e escolha Pix.</li><li>2. Escaneie o QR Code ou cole o código.</li><li>3. Confirme: esta página atualiza sozinha.</li></ol>
              <p className="mt-4 flex items-center justify-center gap-2 text-sm text-white/60"><span className="h-2 w-2 animate-pulse rounded-full bg-sun" /> Aguardando pagamento…</p>
            </>
          )}

          {(order?.status === 'created' || (order?.status === 'pending' && !order.pix && !order.challenge)) && (
            <><div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-white/20 border-t-sun" /><h1 className="mt-4 font-display text-2xl font-extrabold">Pagamento em análise</h1><p className="mt-2 text-white/70">O Mercado Pago está analisando o pagamento. Esta página atualiza sozinha.</p></>
          )}

          {failed && (
            <>
              <div className="text-5xl" aria-hidden>{expired ? '⏰' : '😕'}</div>
              <h1 className="mt-2 font-display text-2xl font-extrabold">{expired ? 'O Pix expirou' : order?.status === 'rejected' ? 'Pagamento recusado' : 'Pagamento não concluído'}</h1>
              <p className="mt-2 text-white/70">{expired ? 'Nenhuma cobrança foi feita. Gere um novo Pix para continuar.' : order?.message || 'Nenhuma cobrança foi feita. Você pode tentar de novo.'}</p>
              <Link href="/checkout" className="btn-buy mt-6 w-full py-4 text-lg">Tentar novamente</Link>
            </>
          )}

          {['refunded', 'charged_back', 'flagged'].includes(order?.status || '') && (
            <><h1 className="font-display text-2xl font-extrabold">Pedido em revisão</h1><p className="mt-2 text-white/70">Este pedido foi estornado ou está em análise. Fale com o suporte: {order?.supportContact}</p></>
          )}
        </div>
      </div>
    </div>
  );
}

/** Autenticação 3DS exigida pelo banco: o formulário é enviado para o emissor dentro de um iframe. */
function Challenge({ c }: { c: { url: string; creq: string } }) {
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { form.current?.submit(); }, [c.url, c.creq]);
  return (
    <div>
      <h1 className="font-display text-2xl font-extrabold">Confirme com o seu banco</h1>
      <p className="mt-1 text-sm text-white/70">Seu banco pediu uma autenticação extra. Conclua abaixo; esta página atualiza sozinha.</p>
      <form ref={form} method="post" action={c.url} target="tds-frame" className="hidden"><input type="hidden" name="creq" value={c.creq} /></form>
      <iframe name="tds-frame" title="Autenticação do cartão" className="mt-4 h-[520px] w-full rounded-2xl bg-white" />
    </div>
  );
}
