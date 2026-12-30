'use client';
import { useEffect, useState } from 'react';
import { api, dt } from '@/components/admin/api';

interface A { id: string; at: number; email: string; action: string; details: Record<string, unknown> }
const NAMES: Record<string, string> = { login: 'Login', update_product: 'Alterou o produto', update_mercadopago: 'Alterou o Mercado Pago', test_mercadopago: 'Testou a conexão', resend_access: 'Reenviou acesso', reconcile_order: 'Conferiu pedido', reconcile_all: 'Reconciliou pendentes' };
export default function Auditoria() {
  const [rows, setRows] = useState<A[]>([]); const [err, setErr] = useState('');
  useEffect(() => { api<A[]>('/api/admin/audit').then(setRows).catch((e) => setErr(e.message)); }, []);
  return (
    <div>
      <h1 className="mb-4 font-display text-2xl font-extrabold">Registro de alterações</h1>
      {err && <p className="text-red-300">{err}</p>}
      <ul className="grid gap-2">
        {rows.map((r) => <li key={r.id} className="rounded-xl border border-white/10 bg-white/5 p-3 text-sm"><b>{NAMES[r.action] || r.action}</b> · {r.email} · <span className="text-white/60">{dt(r.at)}</span><div className="mt-1 break-all font-mono text-xs text-white/50">{JSON.stringify(r.details)}</div></li>)}
        {!rows.length && !err && <li className="text-white/50">Nenhum registro ainda.</li>}
      </ul>
    </div>
  );
}
