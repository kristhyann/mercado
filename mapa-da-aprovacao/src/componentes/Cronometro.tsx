import React from 'react';
import {interpolate} from 'remotion';
import {area, cor, fonte} from '../tema';
import {FPS, QUADROS_CONTAGEM} from '../linhaDoTempo';

/** Percurso de 10 paradas: o pino anda uma por segundo. `quadro` null = ainda na leitura. */
export const Cronometro: React.FC<{quadro: number | null; opacidade: number}> = ({quadro, opacidade}) => {
  const q = quadro ?? 0;
  const restante = Math.ceil((QUADROS_CONTAGEM - q) / FPS);
  const x0 = 196;
  const x1 = area.largura - 28;
  const x = interpolate(q, [0, QUADROS_CONTAGEM], [x0, x1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const pulso = quadro === null ? 1 : interpolate(q % FPS, [0, 8], [1.16, 1], {extrapolateRight: 'clamp'});
  const urgente = quadro !== null && restante <= 3;
  const tom = urgente ? cor.vermelho : cor.dourado;
  return (
    <div style={{position: 'absolute', left: area.lado, top: 1382, width: area.largura, height: 150, opacity: opacidade}}>
      <div
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: 140,
          height: 140,
          display: 'grid',
          placeItems: 'center',
          fontFamily: fonte.titulo,
          fontWeight: 800,
          fontSize: 128,
          lineHeight: 1,
          color: tom,
          transform: `scale(${pulso})`,
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        {restante}
      </div>
      <div
        style={{
          position: 'absolute',
          left: 184,
          top: 0,
          fontFamily: fonte.texto,
          fontWeight: 600,
          fontSize: 36,
          color: cor.branco,
          whiteSpace: 'nowrap',
        }}
      >
        {quadro === null ? 'Leia com calma. O tempo já vai começar.' : 'Comente sua resposta agora!'}
      </div>
      <svg width={area.largura} height={90} style={{position: 'absolute', top: 56, left: 0, overflow: 'visible'}}>
        <path d={`M${x0} 60H${x1}`} stroke={cor.painelBorda} strokeWidth={10} strokeLinecap="round" />
        <path d={`M${x0} 60H${x}`} stroke={tom} strokeWidth={10} strokeLinecap="round" />
        {Array.from({length: 11}, (_, i) => {
          const px = x0 + ((x1 - x0) * i) / 10;
          return (
            <circle key={i} cx={px} cy={60} r={11} fill={px <= x + 0.5 ? tom : cor.marinho} stroke={px <= x + 0.5 ? tom : cor.painelBorda} strokeWidth={5} />
          );
        })}
        <g transform={`translate(${x} 54)`}>
          <path d="M0 0c-6-12-24-20-24-37a24 24 0 0 1 48 0c0 17-18 25-24 37z" fill={cor.branco} />
          <circle cy={-37} r={10} fill={tom} />
        </g>
      </svg>
    </div>
  );
};
