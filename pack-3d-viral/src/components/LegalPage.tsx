import Link from 'next/link';
import { Logo } from './Logo';
export function LegalPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-night px-4 py-8">
      <article className="mx-auto max-w-2xl">
        <Link href="/" aria-label="Página inicial"><Logo /></Link>
        <h1 className="mt-8 font-display text-3xl font-extrabold">{title}</h1>
        <div className="mt-6 space-y-4 leading-relaxed text-white/80 [&_h2]:mt-8 [&_h2]:font-display [&_h2]:text-xl [&_h2]:font-extrabold [&_h2]:text-white [&_li]:ml-5 [&_li]:list-disc">{children}</div>
        <p className="mt-10 text-sm text-white/50">Última atualização: dezembro de 2026.</p>
      </article>
    </div>
  );
}
