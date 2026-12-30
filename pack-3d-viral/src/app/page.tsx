import Landing from '@/components/Landing';
import { pageData } from '@/lib/public-data';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const { product: p, mpOk } = await pageData();
  const videos = p.demoVideos.filter((v) => v.enabled).map(({ id, title, src, poster }) => ({ id, title, src, poster }));
  const ld = {
    '@context': 'https://schema.org', '@type': 'Product', name: p.name, description: p.description, brand: { '@type': 'Brand', name: 'OlhaSó3D' },
    image: '/img/og.jpg', offers: { '@type': 'Offer', priceCurrency: 'BRL', price: (p.priceCents / 100).toFixed(2), availability: p.salesEnabled ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock' },
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, '\\u003c') }} />
      <Landing priceCents={p.priceCents} salesEnabled={p.salesEnabled && mpOk} videos={videos} supportContact={p.supportContact} />
    </>
  );
}
