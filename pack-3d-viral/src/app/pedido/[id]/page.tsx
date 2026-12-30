import type { Metadata } from 'next';
import Order from './Order';

export const metadata: Metadata = { title: 'Seu pedido — Pack 3D Viral', robots: { index: false } };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Order id={id} />;
}
