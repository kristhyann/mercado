import Link from 'next/link';

export function BuyButton({ children, className = '', disabled }: { children: React.ReactNode; className?: string; disabled?: boolean }) {
  if (disabled) return <span className={`btn-buy cursor-not-allowed opacity-60 ${className}`} aria-disabled>Vendas pausadas</span>;
  return <Link href="/checkout" className={`btn-buy ${className}`}>{children}</Link>;
}
