import { notificationsSupported } from '../engine/notifier';
import { isStandalone } from './install';

export interface Check {
  label: string;
  state: 'ok' | 'warn' | 'bad';
  detail: string;
}

export async function runDiagnostics(): Promise<Check[]> {
  const check = (label: string, ok: boolean, good: string, bad: string, level: 'warn' | 'bad' = 'bad'): Check => ({
    label,
    state: ok ? 'ok' : level,
    detail: ok ? good : bad,
  });
  const supported = notificationsSupported();
  const permission = supported ? Notification.permission : 'denied';
  const registration = 'serviceWorker' in navigator ? await navigator.serviceWorker.getRegistration() : undefined;
  const persisted = 'storage' in navigator && (await navigator.storage.persisted().catch(() => false));

  return [
    check('Conexão segura', window.isSecureContext, 'HTTPS ou localhost', 'Abra pelo endereço HTTPS'),
    check('Notificações do sistema', supported, 'Compatível', 'Não disponível neste navegador'),
    check(
      'Permissão',
      permission === 'granted',
      'Autorizada',
      permission === 'default' ? 'Ainda não solicitada' : 'Bloqueada',
      permission === 'default' ? 'warn' : 'bad',
    ),
    check('Service Worker', Boolean(registration?.active), 'Ativo, app disponível offline', 'Inativo; recarregue o app'),
    check('Dados locais', 'indexedDB' in window, 'IndexedDB disponível', 'IndexedDB indisponível'),
    check(
      'Armazenamento protegido',
      persisted,
      'O sistema não apaga os dados sozinho',
      'O sistema pode apagar dados se faltar espaço',
      'warn',
    ),
    check('Controle entre abas', 'locks' in navigator, 'Web Locks disponível', 'Modo simples, sem herança entre abas', 'warn'),
    check('Vibração', 'vibrate' in navigator, 'API disponível', 'Não oferecida por este navegador', 'warn'),
    check('Aplicativo instalado', isStandalone(), 'Aberto como aplicativo', 'Aberto no navegador', 'warn'),
  ];
}
