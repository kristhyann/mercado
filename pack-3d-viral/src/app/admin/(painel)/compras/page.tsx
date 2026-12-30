'use client';
import { useCallback, useEffect, useState } from 'react';
import { api, brl, dt, STATUS } from '@/components/admin/api';

interface Row { id: string; name: string; email: string; amountCents: number; createdAt: number; method: string; status: string; statusDetail: string; paymentId: string; environment: string; emailSentAt: number | null; accessCount: number }
export default function Compras() {
  const [f, setF] = useState({ email: '', status: '', from: '', to: '' });
  const [rows, setRows] = useState<Row[]>([]);
  const [pages, setPages] = useState<(string | null)[]>([null]);
  const [next, setNext] = useState<string | null>(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const qs = (after: string | null, extra: Record<string, string> = {}) => new URLSearchParams(Object.fromEntries(Object.entries({ ...f, ...(after ? { after } : {}), ...extra }).filter(([, v]) => v))).toString();
  const load = useCallback(async (after: string | null) => {
    setBusy(true); setMsg('');
    try { const r = await api<{ rows: Row[]; next: string | null }>(`/api/admin/orders?${qs(after)}`); setRows(r.rows); setNext(r.next); }
    catch (e) { setMsg((e as Error).message); }
    setBusy(false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f]);
  useEffect(() => { load(null); setPages([null]); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const search = (e: React.FormEvent) => { e.preventDefault(); setPages([null]); load(null); };
  const act = async (id: string, kind: 'resend' | 'reconcile') => {
    setMsg('…');
    try { const r = await api<{ status?: string }>(`/api/admin/orders/${id}/${kind}`, { method: 'POST' }); setMsg(kind === 'resend' ? 'Acesso reenviado por e-mail.' : `Status no Mercado Pago: ${STATUS[r.status || '']?.[0] || r.status}`); load(pages[pages.length - 1]); }
    catch (e) { setMsg((e as Error).message); }
  };
  const inp = 'rounded-xl border border-white/15 bg-white/5 px-3 py-2 text-sm';
  return (
    <div>
      <h1 className="mb-4 font-display text-2xl font-extrabold">Compras</h1>
      <form onSubmit={search} className="mb-4 grid gap-2 sm:grid-cols-5">
        <input className={`${inp} sm:col-span-2`} type="email" placeholder="Buscar por e-mail exato" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
        <select className={inp} value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })} aria-label="Status">
          <option value="">Todos os status</option>{Object.entries(STATUS).map(([k, [l]]) => <option key={k} value={k}>{l}</option>)}
        </select>
        <input className={inp} type="date" value={f.from} onChange={(e) => setF({ ...f, from: e.target.value })} aria-label="De" />
        <input className={inp} type="date" value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} aria-label="Até" />
        <div className="flex gap-2 sm:col-span-5">
          <button className="rounded-xl bg-sun px-4 py-2 text-sm font-bold text-ink">Filtrar</button>
          <a className="rounded-xl border border-white/15 px-4 py-2 text-sm hover:bg-white/10" href={`/api/admin/orders?${qs(null, { format: 'csv' })}`}>⬇ Exportar CSV</a>
        </div>
      </form>
      {msg && <p className="mb-3 text-sm text-white/70" role="status">{msg}</p>}
      <div className="overflow-x-auto rounded-2xl border border-white/10">
        <table className="w-full min-w-[900px] text-left text-sm">
          <thead className="bg-white/5 text-xs uppercase text-white/60"><tr>{['Comprador', 'E-mail', 'Valor', 'Data/hora', 'Método', 'Status', 'Transação', 'Ações'].map((h) => <th key={h} className="px-3 py-3">{h}</th>)}</tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-white/5">
                <td className="px-3 py-3">{r.name}</td><td className="px-3 py-3">{r.email}</td><td className="px-3 py-3">{brl(r.amountCents)}</td>
                <td className="px-3 py-3 whitespace-nowrap">{dt(r.createdAt)}</td><td className="px-3 py-3">{r.method === 'pix' ? 'Pix' : 'Cartão'}</td>
                <td className="px-3 py-3"><span className={`rounded-full px-2 py-1 text-xs ${STATUS[r.status]?.[1] || ''}`} title={r.statusDetail}>{STATUS[r.status]?.[0] || r.status}</span>{r.environment === 'test' && <span className="ml-1 text-[10px] text-white/40">teste</span>}</td>
                <td className="px-3 py-3 font-mono text-xs">{r.paymentId || '—'}</td>
                <td className="px-3 py-3 whitespace-nowrap">
                  {r.status === 'approved' && <button onClick={() => act(r.id, 'resend')} className="mr-2 text-xs text-sun underline">Reenviar acesso</button>}
                  {['pending', 'created'].includes(r.status) && <button onClick={() => act(r.id, 'reconcile')} className="text-xs text-lilac underline">Conferir no MP</button>}
                </td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={8} className="px-3 py-8 text-center text-white/50">{busy ? 'Carregando…' : 'Nenhuma compra encontrada.'}</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="mt-4 flex gap-2">
        <button disabled={pages.length < 2} onClick={() => { const p = pages.slice(0, -1); setPages(p); load(p[p.length - 1]); }} className="rounded-xl border border-white/15 px-4 py-2 text-sm disabled:opacity-40">← Anterior</button>
        <button disabled={!next} onClick={() => { setPages([...pages, next]); load(next); }} className="rounded-xl border border-white/15 px-4 py-2 text-sm disabled:opacity-40">Próxima →</button>
      </div>
    </div>
  );
}
