'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Logo } from '../Logo';

const L = [['/admin', 'Dashboard'], ['/admin/compras', 'Compras'], ['/admin/produto', 'Produto'], ['/admin/mercadopago', 'Mercado Pago'], ['/admin/auditoria', 'Auditoria']];
export function AdminNav({ email }: { email: string }) {
  const path = usePathname();
  const logout = async () => { await fetch('/api/admin/session', { method: 'DELETE' }); window.location.href = '/admin/login'; };
  return (
    <header className="border-b border-white/10 bg-black/30">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-3">
        <Logo />
        <nav className="no-scrollbar -mx-1 flex flex-1 gap-1 overflow-x-auto" aria-label="Painel">
          {L.map(([h, t]) => <Link key={h} href={h} className={`whitespace-nowrap rounded-lg px-3 py-2 text-sm ${path === h ? 'bg-sun font-bold text-ink' : 'text-white/70 hover:bg-white/10'}`}>{t}</Link>)}
        </nav>
        <span className="hidden text-xs text-white/50 sm:inline">{email}</span>
        <button onClick={logout} className="rounded-lg border border-white/15 px-3 py-2 text-sm hover:bg-white/10">Sair</button>
      </div>
    </header>
  );
}
