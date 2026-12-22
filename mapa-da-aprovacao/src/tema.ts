import {continueRender, delayRender, staticFile, cancelRender} from 'remotion';

export const cor = {
  marinho: '#0A1730',
  marinhoFundo: '#060E20',
  painel: '#132447',
  painelBorda: '#2A4276',
  linha: '#1D3260',
  dourado: '#FFC629',
  branco: '#FFFFFF',
  suave: '#B9C7E4',
  verde: '#1FB866',
  verdeFundo: '#0E5A38',
  vermelho: '#E05A4E',
};

/** Fora desta área ficam botões, legenda e barra de Reels, TikTok e Shorts. */
export const area = {topo: 210, base: 1540, lado: 100, largura: 880};

export const fonte = {titulo: 'Barlow Condensed', texto: 'Barlow'};

let carregadas = false;
/** Fonte ausente derruba a renderização, em vez de sair com fonte substituta. */
export const carregarFontes = () => {
  if (carregadas || typeof document === 'undefined') return;
  carregadas = true;
  const espera = delayRender('fontes');
  const lista: [string, string, string][] = [
    ...['500', '600', '700'].map((p): [string, string, string] => [fonte.texto, p, `barlow-latin-${p}-normal`]),
    ...['600', '700', '800'].map((p): [string, string, string] => [fonte.titulo, p, `barlow-condensed-latin-${p}-normal`]),
  ];
  Promise.all(
    lista.map(async ([familia, peso, arq]) => {
      const f = new FontFace(familia, `url(${staticFile(`fontes/${arq}.woff2`)})`, {weight: peso});
      document.fonts.add(await f.load());
    }),
  )
    .then(() => continueRender(espera))
    .catch((e) => cancelRender(e));
};
