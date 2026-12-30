import type { ProductConfig } from './types';

/** Valores iniciais do produto (podem ser alterados pelo painel). */
export const DEFAULT_PRODUCT: ProductConfig = {
  name: 'Pack 3D Viral — OlhaSó3D',
  priceCents: 2790,
  description: 'Mais de 90 vídeos 3D prontos para postar no Reels, TikTok e YouTube Shorts.',
  deliveryType: 'link',
  deliveryValue: '',
  supportContact: 'Direct do Instagram @olhaso_3d',
  salesEnabled: false,
  demoVideos: [
    ['cidade-meta', 'Uma cidade em 7 dias'],
    ['missao-marte', 'Missão Marte'],
    ['caramelo-lobos-02', 'Caramelo contra os lobos'],
    ['arranha-ceu', 'Como se constrói um arranha-céu'],
    ['pets-calor', 'Seu pet está com calor?'],
    ['nao-pisque', 'Não pisque por 15 segundos'],
    ['volta-dinossauros', 'Se os dinossauros voltassem'],
    ['coruja-cacada', 'Como a coruja caça no escuro'],
    ['homem-forte', 'Cada seguidor = +100 kg de força'],
    ['periquitao-oncas-02', 'Periquitão contra 10 mil onças'],
  ].map(([id, title]) => ({ id, title, src: `/previews/${id}.mp4`, poster: `/previews/${id}.jpg`, enabled: true })),
};
