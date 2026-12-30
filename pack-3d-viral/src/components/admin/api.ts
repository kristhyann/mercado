'use client';
/** Chamada às rotas /api/admin (o cookie httpOnly vai automaticamente). */
export async function api<T = unknown>(path: string, init: RequestInit = {}): Promise<T> {
  const r = await fetch(path, { ...init, headers: { 'Content-Type': 'application/json', ...(init.headers || {}) }, cache: 'no-store' });
  if (r.status === 401) { window.location.href = '/admin/login'; throw new Error('Sessão expirada'); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error((j as { message?: string }).message || (j as { error?: string }).error || 'Erro');
  return j as T;
}
export const brl = (c: number) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
export const dt = (ms: number) => new Date(ms).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
export const STATUS: Record<string, [string, string]> = {
  approved: ['Aprovado', 'bg-green-500/20 text-green-300'], pending: ['Pendente', 'bg-yellow-500/20 text-yellow-200'], created: ['Criado', 'bg-white/10 text-white/70'],
  rejected: ['Recusado', 'bg-red-500/20 text-red-300'], cancelled: ['Cancelado', 'bg-white/10 text-white/60'], expired: ['Expirado', 'bg-white/10 text-white/60'],
  refunded: ['Estornado', 'bg-purple-500/20 text-purple-200'], charged_back: ['Contestado', 'bg-purple-500/20 text-purple-200'], flagged: ['Bloqueado (valor)', 'bg-orange-500/20 text-orange-200'],
};
