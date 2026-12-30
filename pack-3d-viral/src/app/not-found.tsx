import Link from 'next/link';
export default function NotFound() {
  return <div className="grid min-h-screen place-items-center bg-night px-4 text-center"><div><p className="txt-3d font-display text-7xl font-extrabold">404</p><p className="mt-4 text-white/70">Página não encontrada.</p><Link href="/" className="mt-6 inline-block text-sun underline">Voltar ao início</Link></div></div>;
}
