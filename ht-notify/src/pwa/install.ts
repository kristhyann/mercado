import { Observable } from '../state/observable';

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export type InstallGuide = 'ios-safari' | 'ios-other' | 'android' | 'mac-safari' | 'firefox-desktop' | 'desktop';

const standaloneQuery = '(display-mode: standalone)';

export const isStandalone = (): boolean =>
  window.matchMedia(standaloneQuery).matches ||
  ('standalone' in navigator && (navigator as { standalone?: boolean }).standalone === true);

export function detectGuide(userAgent: string, touchPoints: number): InstallGuide {
  const ios = /iPhone|iPad|iPod/.test(userAgent) || (userAgent.includes('Macintosh') && touchPoints > 1);
  if (ios) return /CriOS|FxiOS|EdgiOS|OPiOS/.test(userAgent) ? 'ios-other' : 'ios-safari';
  if (userAgent.includes('Android')) return 'android';
  if (userAgent.includes('Firefox/')) return 'firefox-desktop';
  if (userAgent.includes('Safari/') && !/Chrom|Edg/.test(userAgent)) return 'mac-safari';
  return 'desktop';
}

export const INSTALL_STEPS: Record<InstallGuide, string[]> = {
  'ios-safari': [
    'Toque em Compartilhar na barra do Safari.',
    'Escolha “Adicionar à Tela de Início”.',
    'Abra o HT Notify pelo novo ícone. No iPhone, as notificações só funcionam assim (iOS 16.4 ou superior).',
  ],
  'ios-other': [
    'Toque em Compartilhar no navegador.',
    'Escolha “Adicionar à Tela de Início”. Se a opção não aparecer, abra este endereço no Safari.',
    'Abra o HT Notify pelo novo ícone para liberar as notificações (iOS 16.4 ou superior).',
  ],
  android: [
    'Abra o menu do navegador (⋮).',
    'Toque em “Instalar aplicativo” ou “Adicionar à tela inicial”.',
    'Confirme e abra o HT Notify pelo novo ícone.',
  ],
  'mac-safari': ['Abra o menu Arquivo do Safari.', 'Escolha “Adicionar ao Dock”.'],
  'firefox-desktop': [
    'O Firefox para computador pode não oferecer instalação de aplicativos web.',
    'Para instalar, abra este endereço no Chrome ou no Edge.',
  ],
  desktop: [
    'Procure o ícone de instalação no fim da barra de endereço.',
    'Se ele não aparecer, abra o menu do navegador e escolha “Instalar HT Notify”.',
  ],
};

export interface InstallState {
  installed: boolean;
  /** O navegador liberou o diálogo nativo de instalação. */
  promptable: boolean;
}

class InstallController extends Observable<InstallState> {
  private event: InstallPromptEvent | null = null;

  constructor() {
    super({ installed: false, promptable: false });
  }

  /** Precisa rodar antes do React: o evento pode chegar muito cedo. */
  listen(): void {
    this.set({ installed: isStandalone(), promptable: false });
    window.addEventListener('beforeinstallprompt', (event) => {
      event.preventDefault();
      this.event = event as InstallPromptEvent;
      this.set({ installed: isStandalone(), promptable: true });
    });
    window.addEventListener('appinstalled', () => {
      this.event = null;
      this.set({ installed: true, promptable: false });
    });
    window.matchMedia(standaloneQuery).addEventListener('change', () => {
      if (isStandalone()) this.set({ installed: true, promptable: false });
    });
  }

  async prompt(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
    const event = this.event;
    if (!event) return 'unavailable';
    // Cada evento só pode ser usado uma vez.
    this.event = null;
    this.set({ ...this.get(), promptable: false });
    await event.prompt();
    return (await event.userChoice).outcome;
  }
}

export const install = new InstallController();
