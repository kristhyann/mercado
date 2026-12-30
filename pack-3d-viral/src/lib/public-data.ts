import 'server-only';
import { cache } from 'react';
import { getMpRuntime, getProduct } from './config';
import { DEFAULT_PRODUCT } from './defaults';
import type { ProductConfig } from './types';

/** Dados do produto para as páginas públicas (lidos a cada acesso: preço e vendas
 *  mudam na hora em que o painel salva), com fallback se o banco estiver indisponível. */
export const pageData = cache(async (): Promise<{ product: ProductConfig; mpOk: boolean }> => {
  try {
    const [product, mp] = await Promise.all([getProduct(), getMpRuntime()]);
    return { product, mpOk: !!mp };
  } catch {
    return { product: DEFAULT_PRODUCT, mpOk: false };
  }
});
export async function pageProduct() { return (await pageData()).product; }
