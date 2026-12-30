'use client';
import { useEffect, useState } from 'react';
import { api, brl } from '@/components/admin/api';

interface Stats { approved: number; grossCents: number; pending: number; cancelled: number; rejected: number; today: { n: number; cents: number }; month: { n: number; cents: number } }
export default function Dashboard() {
  const [s, setS] = useState<Stats | null>(null);
  const [err, setErr] = useState('');
  const [rec, setRec] = useState('');
  const load = () => api<Stats>('/api/admin/stats').then(setS).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []);
  const reconcile = async () => { setRec('Conferindo…'); try { const r = await api<{ checked: number; changed: number }>('/api/admin/reconcile', { method: 'POST' }); setRec(`${r.checked} pendentes conferidos, ${r.changed} atualizados.`); load(); } catch (e) { setRec((e as Error).message); } };
  const cards = s ? [
    ['Compras aprovadas', String(s.approved)], ['Faturamento bruto', brl(s.grossCents)], ['Pendentes', String(s.pending)],
    ['Recusadas', String(s.rejected)], ['Canceladas/expiradas', String(s.cancelled)], ['Ticket médio', s.approved ? brl(Math.round(s.grossCents / s.approved)) : '—'], ['Vendas hoje', `${s.today.n} · ${brl(s.today.cents)}`], ['Vendas no mês', `${s.month.n} · ${brl(s.month.cents)}`],
  ] : [];
  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-extrabold">Dashboard</h1>
        <button onClick={reconcile} className="rounded-xl border border-white/15 px-4 py-2 text-sm hover:bg-white/10">↻ Reconciliar pendentes com o Mercado Pago</button>
      </div>
      {rec && <p className="mb-4 text-sm text-white/70">{rec}</p>}
      {err && <p role="alert" className="text-red-300">{err}</p>}
      {!s && !err && <p className="text-white/60">Carregando…</p>}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {cards.map(([l, v]) => <div key={l} className="rounded-2xl border border-white/10 bg-white/5 p-5"><div className="text-xs text-white/60">{l}</div><div className="mt-1 font-display text-2xl font-extrabold text-sun">{v}</div></div>)}
      </div>
      <p className="mt-6 text-xs text-white/50">Faturamento bruto = soma dos pedidos aprovados (antes das taxas do Mercado Pago). Datas no horário de Brasília.</p>
    </div>
  );
}
