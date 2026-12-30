import type { Metadata, Viewport } from 'next';
import localFont from 'next/font/local';
import './globals.css';

const display = localFont({
  src: [
    { path: '../../node_modules/@fontsource/bricolage-grotesque/files/bricolage-grotesque-latin-700-normal.woff2', weight: '700' },
    { path: '../../node_modules/@fontsource/bricolage-grotesque/files/bricolage-grotesque-latin-800-normal.woff2', weight: '800' },
  ],
  variable: '--font-display', display: 'swap',
});
const body = localFont({
  src: [
    { path: '../../node_modules/@fontsource/poppins/files/poppins-latin-400-normal.woff2', weight: '400' },
    { path: '../../node_modules/@fontsource/poppins/files/poppins-latin-600-normal.woff2', weight: '600' },
    { path: '../../node_modules/@fontsource/poppins/files/poppins-latin-800-normal.woff2', weight: '800' },
  ],
  variable: '--font-body', display: 'swap',
});

const site = process.env.APP_URL || 'http://localhost:3000';
export const metadata: Metadata = {
  metadataBase: new URL(site),
  title: 'Pack 3D Viral — +90 vídeos 3D prontos para postar | OlhaSó3D',
  description: 'Mais de 90 vídeos 3D prontos para Reels, TikTok e YouTube Shorts. Sem editar, sem aparecer. Pagamento único de R$ 27,90.',
  keywords: ['pack de vídeos 3D', 'vídeos prontos para postar', 'reels prontos', 'conteúdo para tiktok', 'OlhaSó3D'],
  openGraph: {
    type: 'website', locale: 'pt_BR', siteName: 'OlhaSó3D', url: '/',
    title: 'Pack 3D Viral — +90 vídeos 3D prontos para postar',
    description: 'Comece a postar vídeos 3D sem criar nem editar nada. R$ 27,90, pagamento único.',
    images: [{ url: '/img/og.jpg', width: 1200, height: 630, alt: 'Pack 3D Viral — OlhaSó3D' }],
  },
  twitter: { card: 'summary_large_image', images: ['/img/og.jpg'] },
  alternates: { canonical: '/' },
};
export const viewport: Viewport = { themeColor: '#07060f', width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={`${display.variable} ${body.variable}`}>
      <body className="bg-ink font-body text-white antialiased">{children}</body>
    </html>
  );
}
