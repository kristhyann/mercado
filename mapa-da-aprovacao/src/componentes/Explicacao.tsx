import React from 'react';
import {interpolate, spring, useCurrentFrame} from 'remotion';
import {area, cor, fonte} from '../tema';
import {ENTRADA_FALA, FPS, type LinhaDoTempo} from '../linhaDoTempo';
import type {Narracao, Questao, TipoTela} from '../tipos';
import {CaixaSegura, Rico} from './Texto';

const rotulo: Record<TipoTela, string> = {
  porque: 'Por que é essa',
  pegadinha: 'A pegadinha',
  fundamento: 'O fundamento',
  macete: 'Para não esquecer',
};
const tomDe: Record<TipoTela, string> = {
  porque: cor.verde,
  pegadinha: cor.vermelho,
  fundamento: cor.dourado,
  macete: cor.dourado,
};

const icone: Record<TipoTela, React.ReactNode> = {
  porque: <path d="M-13 1l9 9L14-9" />,
  pegadinha: <path d="M0-15V4M0 14v.5" />,
  fundamento: <path d="M-14-13H14M0-13V14M-9 14H9M-14-13l-5 13h10zM14-13l-5 13h10z" strokeWidth={4} />,
  macete: <path d="M-9-15H9V15L0 6l-9 9z" />,
};

/** As paradas acumulam na rota: ao final, a tela inteira serve de resumo para salvar. */
export const Explicacao: React.FC<{questao: Questao; tempo: LinhaDoTempo; narracao: Narracao | null}> = ({
  questao,
  tempo,
  narracao,
}) => {
  const f = useCurrentFrame();
  const certa = questao.alternativas.find((a) => a.letra === questao.gabarito)!;
  const entra = spring({frame: f, fps: FPS, config: {damping: 200}, durationInFrames: 16});
  return (
    <>
      <div
        style={{
          position: 'absolute',
          left: area.lado,
          top: 320,
          width: area.largura,
          boxSizing: 'border-box',
          padding: '22px 30px',
          borderRadius: 22,
          background: cor.verdeFundo,
          border: `3px solid ${cor.verde}`,
          fontFamily: fonte.texto,
          color: cor.branco,
          opacity: entra,
          transform: `translateY(${(1 - entra) * 40}px)`,
        }}
      >
        <div style={{fontSize: 32, fontWeight: 600, color: '#BFEFD4'}}>{questao.conceito}</div>
        <div style={{fontSize: 44, fontWeight: 700, lineHeight: 1.15, marginTop: 6}}>
          {questao.formato === 'certo_errado' ? `Gabarito: ${certa.texto}` : `${certa.letra}) ${certa.texto}`}
        </div>
      </div>
      <CaixaSegura
        nome={`explicação ${questao.id}`}
        style={{position: 'absolute', left: area.lado, top: 550, width: area.largura + 40, paddingRight: 40, boxSizing: 'border-box', height: 980, display: 'flex', flexDirection: 'column'}}
      >
        {questao.explicacao.map((e, i) => {
          const local = f - (tempo.passos[i].inicio - tempo.explicacao.inicio);
          const s = spring({frame: local, fps: FPS, config: {damping: 200}, durationInFrames: 18});
          const ultimo = i === questao.explicacao.length - 1;
          const proximo = ultimo ? 0 : tempo.passos[i + 1].inicio - tempo.explicacao.inicio;
          const rota = ultimo ? 0 : interpolate(f, [proximo - 12, proximo + 4], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
          const foco = ultimo ? 1 : interpolate(f, [proximo, proximo + 12], [1, 0.86], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
          const tom = tomDe[e.tipo];
          return (
            <div key={i} style={{display: 'flex', gap: 30, opacity: s}}>
              <div style={{width: 76, position: 'relative', flexShrink: 0}}>
                <div style={{position: 'absolute', left: 34, top: 76, bottom: 0, width: 8, borderRadius: 4, background: cor.dourado, transformOrigin: 'top', transform: `scaleY(${rota})`}} />
                <svg width={76} height={76} viewBox="-38 -38 76 76" style={{transform: `scale(${0.6 + 0.4 * s})`}}>
                  <rect x={-25} y={-25} width={50} height={50} rx={8} transform="rotate(45)" fill={tom} />
                  <g fill="none" stroke={tom === cor.dourado ? cor.marinho : cor.branco} strokeWidth={6} strokeLinecap="round" strokeLinejoin="round">
                    {icone[e.tipo]}
                  </g>
                </svg>
              </div>
              <div style={{flex: 1, paddingBottom: ultimo ? 0 : 44, transform: `translateX(${(1 - s) * 40}px)`, opacity: foco}}>
                <div style={{fontFamily: fonte.titulo, fontWeight: 700, fontSize: 46, lineHeight: 1.1, color: tom, paddingTop: 10}}>
                  {rotulo[e.tipo]}
                </div>
                <div style={{fontFamily: fonte.texto, fontWeight: 500, fontSize: 46, lineHeight: 1.24, color: cor.branco, marginTop: 8}}>
                  <Rico
                    texto={e.texto}
                    estilo={{color: cor.dourado}}
                    tempos={narracao?.trechos[`passo${i}`]?.palavras}
                    agora={(local - ENTRADA_FALA) / FPS}
                  />
                </div>
              </div>
            </div>
          );
        })}
      </CaixaSegura>
    </>
  );
};
