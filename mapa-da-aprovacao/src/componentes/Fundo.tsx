import React from 'react';
import {AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig} from 'remotion';
import {cor} from '../tema';
import type {Fundo as Tipo} from '../tipos';

const curva = (cx: number, cy: number, r: number, fase: number) => {
  const p: string[] = [];
  for (let i = 0; i <= 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    const raio = r * (1 + 0.13 * Math.sin(a * 3 + fase) + 0.07 * Math.sin(a * 5 - fase * 2));
    p.push(`${(cx + raio * Math.cos(a)).toFixed(1)},${(cy + raio * Math.sin(a) * 1.25).toFixed(1)}`);
  }
  return `M${p.join('L')}Z`;
};

const Contorno = () => (
  <>
    {Array.from({length: 13}, (_, i) => (
      <path key={i} d={curva(860, 420, 70 + i * 95, 0.7 + i * 0.12)} strokeWidth={i % 4 === 0 ? 4 : 2} />
    ))}
  </>
);

const Ruas = () => (
  <g transform="rotate(-14 540 960)">
    {[-160, 40, 190, 420, 560, 800, 960, 1190].map((x, i) => (
      <path key={`v${i}`} d={`M${x} -300V2300`} strokeWidth={i % 3 === 0 ? 12 : 3} />
    ))}
    {[-120, 60, 330, 470, 700, 1010, 1160, 1420, 1660, 1790, 2040].map((y, i) => (
      <path key={`h${i}`} d={`M-300 ${y}H1400`} strokeWidth={i % 4 === 1 ? 12 : 3} />
    ))}
    <path d="M-300 1900L1400 200" strokeWidth={16} />
  </g>
);

const Bussola = () => (
  <g transform="translate(540 960)">
    {[260, 420, 600, 820, 1060].map((r, i) => (
      <circle key={r} r={r} strokeWidth={i % 2 ? 2 : 4} />
    ))}
    {Array.from({length: 48}, (_, i) => (
      <path key={i} d={`M0 ${i % 4 ? -575 : -545}V-600`} strokeWidth={i % 4 ? 3 : 6} transform={`rotate(${i * 7.5})`} />
    ))}
    <path d="M0 -540L46 0L0 540L-46 0Z M-540 0L0 46L540 0L0 -46Z" strokeWidth={3} />
  </g>
);

/** Traçados de mapa em contraste baixo: dão identidade sem competir com o texto. */
export const Fundo: React.FC<{tipo: Tipo}> = ({tipo}) => {
  const f = useCurrentFrame();
  const {durationInFrames} = useVideoConfig();
  const s = interpolate(f, [0, Math.max(1, durationInFrames)], [1, 1.09]);
  return (
    <AbsoluteFill style={{background: `linear-gradient(170deg, ${cor.marinho} 0%, ${cor.marinhoFundo} 100%)`}}>
      <svg viewBox="0 0 1080 1920" width={1080} height={1920} style={{transform: `scale(${s})`, opacity: 0.55}}>
        <g fill="none" stroke={cor.linha}>
          {tipo === 'contorno' ? <Contorno /> : tipo === 'ruas' ? <Ruas /> : <Bussola />}
        </g>
      </svg>
    </AbsoluteFill>
  );
};
