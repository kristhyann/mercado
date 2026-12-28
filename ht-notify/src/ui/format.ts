import { formatCents } from '../domain/money';
import type { Range } from '../domain/planner';
import type { IntervalConfig } from '../domain/types';

export const formatTime = (at: number): string =>
  new Date(at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

export const formatDate = (at: number): string => new Date(at).toLocaleDateString('pt-BR');

export const formatDateTime = (at: number): string =>
  new Date(at).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

export const formatDay = (at: number): string =>
  new Date(at).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });

export function formatDuration(ms: number): string {
  const total = Math.round(ms / 1000);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const parts = [hours && `${hours} h`, minutes && `${minutes} min`, seconds && `${seconds} s`].filter(Boolean);
  return parts.slice(0, 2).join(' ') || '0 s';
}

export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const pad = (value: number) => String(value).padStart(2, '0');
  const hours = Math.floor(total / 3600);
  const clock = `${pad(Math.floor((total % 3600) / 60))}:${pad(total % 60)}`;
  return hours > 0 ? `${pad(hours)}:${clock}` : clock;
}

export const formatRange = (range: Range, format: (value: number) => string): string =>
  range.min === range.max ? format(range.min) : `${format(range.min)} a ${format(range.max)}`;

export const formatEnd = (range: Range): string => {
  const min = formatDateTime(range.min);
  const max = formatDateTime(range.max);
  return min === max ? min : `${min} e ${max}`;
};

export const formatMoneyRange = (range: Range): string => formatRange(range, formatCents);

export function describeInterval(interval: IntervalConfig): string {
  if (interval.mode === 'manual') return 'disparo manual';
  return interval.mode === 'fixed'
    ? `a cada ${formatDuration(interval.ms)}`
    : `a cada ${formatDuration(interval.minMs)} a ${formatDuration(interval.maxMs)}`;
}

export function downloadText(name: string, text: string, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export const fileStamp = (at: number): string => {
  const date = new Date(at);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};
