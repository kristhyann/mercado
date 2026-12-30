'use client';
import { useEffect, useState } from 'react';
import { api } from '@/components/admin/api';

interface Video { id: string; title: string; src: string; poster: string; enabled: boolean }
interface Product { name: string; priceCents: number; description: string; deliveryType: 'link' | 'storage'; deliveryValue: string; supportContact: string; salesEnabled: boolean; demoVideos: Video[] }

export default function Produto() {
  const [p, setP] = useState<Product | null>(null);
  const [price, setPrice] = useState('');
  const [msg, setMsg] = useState('');
  const [nv, setNv] = useState({ title: '', src: '', poster: '' });
  useEffect(() => { api<Product>('/api/admin/product').then((d) => { setP(d); setPrice((d.priceCents / 100).toFixed(2).replace('.', ',')); }).catch((e) => setMsg(e.message)); }, []);
  if (!p) return <p className="text-white/60">{msg || 'Carregando…'}</p>;
  const set = (k: keyof Product, v: unknown) => setP({ ...p, [k]: v } as Product);
  const setV = (i: number, patch: Partial<Video>) => set('demoVideos', p.demoVideos.map((v, j) => (j === i ? { ...v, ...patch } : v)));
  const move = (i: number, d: number) => { const a = [...p.demoVideos]; const j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; set('demoVideos', a); };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    const cents = Math.round(Number(price.replace(/\./g, '').replace(',', '.')) * 100);
    if (!Number.isFinite(cents)) { setMsg('Preço inválido'); return; }
    if (p.salesEnabled && !confirm('Salvar com as vendas ABERTAS? Compradores poderão pagar.')) return;
    setMsg('Salvando…');
    try { await api('/api/admin/product', { method: 'PUT', body: JSON.stringify({ ...p, priceCents: cents }) }); setMsg('✅ Produto salvo.'); setP({ ...p, priceCents: cents }); } catch (err) { setMsg('❌ ' + (err as Error).message); }
  };
  const addVideo = () => {
    if (!nv.title || !nv.src || !nv.poster) { setMsg('Preencha título, vídeo e capa da prévia.'); return; }
    const id = nv.title.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || `video-${Date.now()}`;
    set('demoVideos', [...p.demoVideos, { id, ...nv, enabled: true }]); setNv({ title: '', src: '', poster: '' });
  };
  const inp = 'w-full rounded-xl border border-white/15 bg-white/5 px-3 py-2.5 text-sm';
  return (
    <form onSubmit={save} className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-extrabold">Produto</h1>
        <label className={`flex cursor-pointer items-center gap-3 rounded-xl border px-4 py-2 ${p.salesEnabled ? 'border-green-400 bg-green-500/10' : 'border-white/15'}`}>
          <input type="checkbox" className="h-5 w-5 accent-green-500" checked={p.salesEnabled} onChange={(e) => set('salesEnabled', e.target.checked)} />
          <span className="font-bold">{p.salesEnabled ? 'Vendas abertas' : 'Vendas pausadas'}</span>
        </label>
      </div>
      <section className="grid gap-4 rounded-2xl border border-white/10 bg-white/5 p-5 sm:grid-cols-2">
        <label className="grid gap-1 text-sm sm:col-span-2">Nome do produto<input className={inp} value={p.name} onChange={(e) => set('name', e.target.value)} maxLength={120} /></label>
        <label className="grid gap-1 text-sm">Preço (R$)<input className={inp} inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} /></label>
        <label className="grid gap-1 text-sm">Contato de suporte<input className={inp} value={p.supportContact} onChange={(e) => set('supportContact', e.target.value)} maxLength={160} /></label>
        <label className="grid gap-1 text-sm sm:col-span-2">Descrição<textarea className={inp} rows={3} value={p.description} onChange={(e) => set('description', e.target.value)} maxLength={500} /></label>
      </section>
      <section className="grid gap-3 rounded-2xl border border-white/10 bg-white/5 p-5">
        <h2 className="font-display text-lg font-extrabold">Entrega do produto</h2>
        <div className="flex gap-2">
          {(['link', 'storage'] as const).map((t) => <label key={t} className={`cursor-pointer rounded-xl border px-4 py-2 text-sm ${p.deliveryType === t ? 'border-sun bg-sun/10' : 'border-white/15'}`}><input type="radio" className="sr-only" checked={p.deliveryType === t} onChange={() => set('deliveryType', t)} />{t === 'link' ? '🔗 Link externo' : '🗄️ Arquivo no Firebase Storage'}</label>)}
        </div>
        <label className="grid gap-1 text-sm">{p.deliveryType === 'link' ? 'Link de entrega (ex.: pasta do Google Drive com acesso restrito ao link)' : 'Caminho do arquivo no bucket privado (ex.: entregas/pack-3d-viral.zip)'}
          <input className={`${inp} font-mono`} value={p.deliveryValue} onChange={(e) => set('deliveryValue', e.target.value)} placeholder={p.deliveryType === 'link' ? 'https://…' : 'entregas/pack.zip'} /></label>
        <p className="text-xs text-white/50">O link nunca aparece no código do site: só é liberado pelo servidor para pedidos aprovados. No modo Storage, cada acesso gera um link temporário de 15 minutos.</p>
      </section>
      <section className="grid gap-3 rounded-2xl border border-white/10 bg-white/5 p-5">
        <h2 className="font-display text-lg font-extrabold">Vídeos de demonstração (carrossel)</h2>
        {p.demoVideos.map((v, i) => (
          <div key={v.id + i} className="grid items-center gap-2 rounded-xl bg-black/20 p-3 sm:grid-cols-[auto_1fr_auto]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={v.poster} alt="" className="h-20 w-12 rounded object-cover" />
            <div className="grid gap-1">
              <input className={inp} value={v.title} onChange={(e) => setV(i, { title: e.target.value })} aria-label="Título" />
              <span className="truncate font-mono text-[11px] text-white/40">{v.src}</span>
            </div>
            <div className="flex items-center gap-1">
              <button type="button" onClick={() => move(i, -1)} className="rounded-lg border border-white/15 px-2 py-1" aria-label="Subir">↑</button>
              <button type="button" onClick={() => move(i, 1)} className="rounded-lg border border-white/15 px-2 py-1" aria-label="Descer">↓</button>
              <label className="flex items-center gap-1 px-2 text-xs"><input type="checkbox" checked={v.enabled} onChange={(e) => setV(i, { enabled: e.target.checked })} /> ativo</label>
              <button type="button" onClick={() => set('demoVideos', p.demoVideos.filter((_, j) => j !== i))} className="rounded-lg border border-red-400/40 px-2 py-1 text-red-300" aria-label="Remover">✕</button>
            </div>
          </div>
        ))}
        <div className="grid gap-2 rounded-xl border border-dashed border-white/15 p-3 sm:grid-cols-4">
          <input className={inp} placeholder="Título" value={nv.title} onChange={(e) => setNv({ ...nv, title: e.target.value })} />
          <input className={inp} placeholder="Vídeo (https:// ou /previews/x.mp4)" value={nv.src} onChange={(e) => setNv({ ...nv, src: e.target.value })} />
          <input className={inp} placeholder="Capa (https:// ou /previews/x.jpg)" value={nv.poster} onChange={(e) => setNv({ ...nv, poster: e.target.value })} />
          <button type="button" onClick={addVideo} className="rounded-xl border border-white/15 px-3 py-2 text-sm hover:bg-white/10">+ Adicionar prévia</button>
        </div>
        <p className="text-xs text-white/50">Use apenas prévias curtas (alguns segundos), nunca os arquivos completos do pack.</p>
      </section>
      <div className="sticky bottom-3 flex items-center gap-3">
        <button className="rounded-xl bg-sun px-6 py-3 font-extrabold text-ink shadow-lg">Salvar alterações</button>
        {msg && <span role="status" className="text-sm text-white/80">{msg}</span>}
      </div>
    </form>
  );
}
