import type { Metadata } from 'next';
import Checkout from './Checkout';

export const metadata: Metadata = { title: 'Finalizar compra — Pack 3D Viral', robots: { index: false } };
export default function Page() { return <Checkout />; }
