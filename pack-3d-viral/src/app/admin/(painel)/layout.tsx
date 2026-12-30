import { redirect } from 'next/navigation';
import type { Metadata } from 'next';
import { currentAdmin } from '@/lib/auth';
import { AdminNav } from '@/components/admin/AdminNav';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Painel — OlhaSó3D', robots: { index: false, follow: false } };

/** Toda página do painel exige sessão de administrador válida (verificada no servidor). */
export default async function PainelLayout({ children }: { children: React.ReactNode }) {
  const admin = await currentAdmin();
  if (!admin) redirect('/admin/login');
  return (
    <div className="min-h-screen bg-[#0b0918] text-white">
      <AdminNav email={admin.email || ''} />
      <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
    </div>
  );
}
