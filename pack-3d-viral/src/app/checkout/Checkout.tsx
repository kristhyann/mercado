'use client';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Logo } from '@/components/Logo';
import { brl } from '@/lib/format';

interface PublicConfig { name: string; priceCents: number; salesEnabled: boolean; publicKey: string | null; supportContact: string }
type Method = 'pix' | 'card';
declare global { interface Window { MercadoPago?: new (key: string, opts?: { locale: string }) => { bricks: () => { create: (t: string, id: string, s: unknown) => Promise<{ unmount: () => void }> } } } }

const newKey = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`);
export const saveToken = (id: string, t: string) => { try { localStorage.setItem(`pack3d:order:${id}`, t); localStorage.setItem('pack3d:last', id); } catch { /* modo privado */ } };

function loadSdk(): Promise<void> {
  if (window.MercadoPago) return Promise.resolve();
  return new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = 'https://sdk.mercadopago.com/js/v2'; s.async = true;
    s.onload = () => res(); s.onerror = () => rej(new Error('sdk')); document.head.appendChild(s);
  });
}

export default function Checkout() {
  const router = useRouter();
  const [cfg, setCfg] = useState<PublicConfig | null>(null);
  const [cfgError, setCfgError] = useState(false);
  const [step, setStep] = useState<1 | 2>(1);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [accept, setAccept] = useState(false);
  const [method, setMethod] = useState<Method>('pix');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const keyRef = useRef(newKey());

  useEffect(() => {
    fetch('/api/public/config', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : Promise.reject())).then(setCfg).catch(() => setCfgError(true));
  }, []);

  const post = useCallback(async (body: Record<string, unknown>) => {
    const r = await fetch('/api/checkout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, idempotencyKey: keyRef.current, name, email }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.message || 'Não foi possível concluir. Tente novamente.');
    return j as { orderId: string; accessToken: string; status: string; message?: string };
  }, [name, email]);

  const goOrder = (r: { orderId: string; accessToken: string }) => { saveToken(r.orderId, r.accessToken); router.push(`/pedido/${r.orderId}#t=${r.accessToken}`); };

  const payPix = async () => {
    setBusy(true); setError('');
    try { goOrder(await post({ method: 'pix' })); }
    catch (e) { setError((e as Error).message); keyRef.current = newKey(); setBusy(false); }
  };

  const validStep1 = name.trim().split(/\s+/).length >= 2 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim()) && accept;

  if (cfgError) return <Shell><p className="text-center text-white/80">Não foi possível carregar o checkout. Atualize a página.</p></Shell>;
  if (!cfg) return <Shell><div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-white/20 border-t-sun" aria-label="Carregando" /></Shell>;
  if (!cfg.salesEnabled) return <Shell><p className="text-center text-white/80">As vendas estão pausadas no momento. Fale com o suporte: {cfg.supportContact}</p><p className="mt-6 text-center"><Link href="/" className="text-sun underline">Voltar</Link></p></Shell>;

  return (
    <Shell>
      <div className="mb-6 flex items-center gap-4 rounded-2xl bg-white/5 p-4">
        <Image src="/img/avatar.png" alt="" width={56} height={56} className="rounded-xl" />
        <div className="flex-1"><div className="font-display font-extrabold leading-tight">{cfg.name}</div><div className="text-xs text-white/60">+90 vídeos 3D · pagamento único</div></div>
        <div className="font-display text-2xl font-extrabold text-sun">{brl(cfg.priceCents)}</div>
      </div>

      {step === 1 && (
        <form onSubmit={(e) => { e.preventDefault(); if (validStep1) setStep(2); }} className="grid gap-4" noValidate>
          <h1 className="font-display text-2xl font-extrabold">Seus dados</h1>
          <label className="grid gap-1 text-sm">Nome completo
            <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" required maxLength={80} className="rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-base outline-none focus:border-sun" placeholder="Seu nome e sobrenome" />
          </label>
          <label className="grid gap-1 text-sm">E-mail (onde você recebe o acesso)
            <input value={email} onChange={(e) => setEmail(e.target.value)} type="email" inputMode="email" autoComplete="email" required maxLength={120} className="rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-base outline-none focus:border-sun" placeholder="voce@email.com" />
          </label>
          <label className="flex items-start gap-3 text-sm text-white/75">
            <input type="checkbox" checked={accept} onChange={(e) => setAccept(e.target.checked)} className="mt-1 h-5 w-5 accent-lime" />
            <span>Li e aceito os <Link href="/termos" target="_blank" className="text-sun underline">termos de compra</Link> e a <Link href="/privacidade" target="_blank" className="text-sun underline">política de privacidade</Link>.</span>
          </label>
          <button type="submit" disabled={!validStep1} className="btn-buy py-4 text-lg disabled:cursor-not-allowed disabled:opacity-50">Continuar para o pagamento</button>
        </form>
      )}

      {step === 2 && (
        <div className="grid gap-5">
          <div className="flex items-center justify-between">
            <h1 className="font-display text-2xl font-extrabold">Pagamento</h1>
            <button type="button" onClick={() => setStep(1)} className="text-sm text-white/60 underline">Alterar dados</button>
          </div>
          <div role="tablist" aria-label="Forma de pagamento" className="grid grid-cols-2 gap-2 rounded-2xl bg-white/5 p-1.5">
            {(['pix', 'card'] as Method[]).map((m) => (
              <button key={m} role="tab" aria-selected={method === m} type="button" onClick={() => { setMethod(m); setError(''); }}
                className={`rounded-xl px-4 py-3 font-bold transition ${method === m ? 'bg-sun text-ink shadow-[0_4px_0_#a16207]' : 'text-white/70 hover:bg-white/10'}`}>
                {m === 'pix' ? '⚡ Pix' : '💳 Cartão'}
              </button>
            ))}
          </div>
          {error && <p role="alert" className="rounded-xl border border-red-400/40 bg-red-500/10 p-3 text-sm text-red-200">{error}</p>}
          {method === 'pix' ? (
            <div className="grid gap-4">
              <ul className="grid gap-1 text-sm text-white/75"><li>✔ Aprovação em segundos</li><li>✔ O código vale por 30 minutos</li><li>✔ Acesso liberado automaticamente</li></ul>
              <button type="button" onClick={payPix} disabled={busy} className="btn-buy py-4 text-lg disabled:opacity-60">{busy ? 'Gerando Pix…' : `Gerar Pix de ${brl(cfg.priceCents)}`}</button>
            </div>
          ) : (
            <CardBrick key={keyRef.current} publicKey={cfg.publicKey!} amount={cfg.priceCents / 100} email={email.trim()}
              onPay={async (d) => {
                setError('');
                try {
                  const r = await post({ method: 'card', ...d });
                  if (r.status === 'rejected') { keyRef.current = newKey(); setError(r.message || 'Pagamento recusado.'); setMethod('pix'); setTimeout(() => setMethod('card'), 0); return; }
                  goOrder(r);
                } catch (e) { keyRef.current = newKey(); setError((e as Error).message); setMethod('pix'); setTimeout(() => setMethod('card'), 0); }
              }} />
          )}
          <p className="text-center text-xs text-white/50">🔒 Pagamento processado pelo Mercado Pago. Não armazenamos os dados do seu cartão.</p>
        </div>
      )}
    </Shell>
  );
}

interface BrickData { token: string; issuer_id?: string; payment_method_id: string; installments: number; payer?: { email?: string; identification?: { type: string; number: string } } }
function CardBrick({ publicKey, amount, email, onPay }: { publicKey: string; amount: number; email: string; onPay: (d: Record<string, unknown>) => Promise<void> }) {
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const onPayRef = useRef(onPay); onPayRef.current = onPay;
  useEffect(() => {
    let ctrl: { unmount: () => void } | undefined; let dead = false;
    loadSdk().then(async () => {
      if (dead || !window.MercadoPago) return;
      const mp = new window.MercadoPago(publicKey, { locale: 'pt-BR' });
      ctrl = await mp.bricks().create('cardPayment', 'card-brick', {
        initialization: { amount, payer: { email } },
        customization: { paymentMethods: { maxInstallments: 1, minInstallments: 1 }, visual: { style: { theme: 'dark' } } },
        callbacks: {
          onReady: () => !dead && setState('ready'),
          onError: () => !dead && setState((s) => (s === 'loading' ? 'error' : s)),
          onSubmit: (d: BrickData) => onPayRef.current({
            token: d.token, paymentMethodId: d.payment_method_id, issuerId: d.issuer_id ? String(d.issuer_id) : undefined,
            installments: 1, identification: d.payer?.identification?.number ? { type: d.payer.identification.type, number: d.payer.identification.number.replace(/\D/g, '') } : undefined,
          }),
        },
      });
      if (dead) ctrl.unmount();
    }).catch(() => !dead && setState('error'));
    return () => { dead = true; try { ctrl?.unmount(); } catch { /* já desmontado */ } };
  }, [publicKey, amount, email]);
  return (
    <div>
      {state === 'loading' && <p className="py-6 text-center text-sm text-white/60">Carregando pagamento seguro…</p>}
      {state === 'error' && <p role="alert" className="rounded-xl bg-red-500/10 p-3 text-sm text-red-200">Não foi possível carregar o formulário do cartão. Tente o Pix ou atualize a página.</p>}
      <div id="card-brick" />
    </div>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-gradient-to-b from-night to-ink px-4 py-6">
      <div className="mx-auto max-w-lg">
        <div className="mb-6 flex items-center justify-between"><Link href="/" aria-label="Voltar à página inicial"><Logo /></Link><span className="text-xs text-white/50">🔒 Checkout seguro</span></div>
        <div className="card-glass rounded-3xl p-5 sm:p-7">{children}</div>
      </div>
    </div>
  );
}
