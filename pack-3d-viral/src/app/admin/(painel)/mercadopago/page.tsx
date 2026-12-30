'use client';
import { useEffect, useState } from 'react';
import { api, dt } from '@/components/admin/api';

interface Mp { publicKey: string; hasAccessToken: boolean; accessTokenHint: string; hasWebhookSecret: boolean; webhookSecretHint: string; environment: 'test' | 'production'; lastTest: { ok: boolean; at: number; message: string } | null; webhookUrl: string }
export default function MercadoPago() {
  const [c, setC] = useState<Mp | null>(null);
  const [form, setForm] = useState({ publicKey: '', accessToken: '', webhookSecret: '', environment: 'test' as 'test' | 'production' });
  const [msg, setMsg] = useState('');
  const load = () => api<Mp>('/api/admin/mercadopago').then((d) => { setC(d); setForm((f) => ({ ...f, publicKey: d.publicKey, environment: d.environment, accessToken: '', webhookSecret: '' })); });
  useEffect(() => { load().catch((e) => setMsg(e.message)); }, []);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.environment === 'production' && c?.environment !== 'production' && !confirm('Ativar o ambiente de PRODUÇÃO? Pagamentos passarão a ser cobranças reais.')) return;
    setMsg('Salvando…');
    try { await api('/api/admin/mercadopago', { method: 'PUT', body: JSON.stringify(form) }); setMsg('Salvo. Credenciais guardadas criptografadas.'); await load(); } catch (e) { setMsg((e as Error).message); }
  };
  const test = async () => { setMsg('Testando…'); try { const r = await api<{ ok: boolean; message: string }>('/api/admin/mercadopago/test', { method: 'POST' }); setMsg((r.ok ? '✅ ' : '❌ ') + r.message); await load(); } catch (e) { setMsg((e as Error).message); } };
  const inp = 'w-full rounded-xl border border-white/15 bg-white/5 px-3 py-2.5 font-mono text-sm';
  if (!c) return <p className="text-white/60">{msg || 'Carregando…'}</p>;
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
      <form onSubmit={save} className="grid gap-4 rounded-2xl border border-white/10 bg-white/5 p-5">
        <h1 className="font-display text-2xl font-extrabold">Mercado Pago</h1>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          Status: {c.lastTest ? <span className={c.lastTest.ok ? 'text-green-300' : 'text-red-300'}>{c.lastTest.ok ? 'Conectado' : 'Falhou'} — {c.lastTest.message} ({dt(c.lastTest.at)})</span> : <span className="text-white/60">{c.hasAccessToken ? 'não testado' : 'não configurado'}</span>}
        </div>
        <fieldset className="grid gap-2"><legend className="mb-1 text-sm font-semibold">Ambiente</legend>
          <div className="flex gap-2">{(['test', 'production'] as const).map((e) => <label key={e} className={`cursor-pointer rounded-xl border px-4 py-2 text-sm ${form.environment === e ? 'border-sun bg-sun/10' : 'border-white/15'}`}><input type="radio" className="sr-only" checked={form.environment === e} onChange={() => setForm({ ...form, environment: e })} />{e === 'test' ? '🧪 Testes' : '🚀 Produção'}</label>)}</div>
          <p className="text-xs text-white/50">Use as credenciais de teste no ambiente de testes e as de produção no de produção.</p>
        </fieldset>
        <label className="grid gap-1 text-sm">Public Key<input className={inp} value={form.publicKey} onChange={(e) => setForm({ ...form, publicKey: e.target.value })} placeholder="APP_USR-... ou TEST-..." autoComplete="off" /></label>
        <label className="grid gap-1 text-sm">Access Token {c.hasAccessToken && <span className="text-xs text-white/50">atual: {c.accessTokenHint} — deixe vazio para manter</span>}
          <input className={inp} type="password" value={form.accessToken} onChange={(e) => setForm({ ...form, accessToken: e.target.value })} placeholder={c.hasAccessToken ? '••••••••' : 'APP_USR-...'} autoComplete="new-password" /></label>
        <label className="grid gap-1 text-sm">Assinatura secreta do webhook {c.hasWebhookSecret && <span className="text-xs text-white/50">atual: {c.webhookSecretHint} — deixe vazio para manter</span>}
          <input className={inp} type="password" value={form.webhookSecret} onChange={(e) => setForm({ ...form, webhookSecret: e.target.value })} placeholder={c.hasWebhookSecret ? '••••••••' : 'gerada no painel do Mercado Pago'} autoComplete="new-password" /></label>
        <div className="flex flex-wrap gap-2">
          <button className="rounded-xl bg-sun px-5 py-2.5 font-bold text-ink">Salvar</button>
          <button type="button" onClick={test} className="rounded-xl border border-white/15 px-5 py-2.5 hover:bg-white/10">Testar conexão</button>
        </div>
        {msg && <p role="status" className="text-sm text-white/80">{msg}</p>}
      </form>
      <aside className="grid content-start gap-3 rounded-2xl border border-white/10 bg-white/5 p-5 text-sm text-white/75">
        <h2 className="font-display text-lg font-extrabold text-white">Configurar o webhook</h2>
        <p>URL de notificação (copie no Mercado Pago):</p>
        <code className="break-all rounded-lg bg-black/40 p-2 text-xs text-sun">{c.webhookUrl}</code>
        <ol className="list-decimal space-y-1 pl-5">
          <li>Acesse <b>Mercado Pago Developers → Suas integrações</b> e abra a sua aplicação.</li>
          <li>Em <b>Webhooks → Configurar notificações</b>, cole a URL acima no modo de teste e no de produção.</li>
          <li>Marque o evento <b>Pagamentos</b> e salve.</li>
          <li>Copie a <b>assinatura secreta</b> gerada e cole no campo ao lado.</li>
          <li>Em <b>Credenciais</b>, copie a Public Key e o Access Token do ambiente escolhido.</li>
        </ol>
        <p className="text-xs text-white/50">Os segredos ficam criptografados (AES-256-GCM) no banco e nunca são enviados ao navegador. Sem a assinatura secreta, o webhook recusa as notificações; o status também é conferido direto na API.</p>
      </aside>
    </div>
  );
}
