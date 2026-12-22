import React from 'react';
import {AbsoluteFill, interpolate, spring, useCurrentFrame} from 'remotion';
import {area, cor, fonte} from '../tema';
import {FPS} from '../linhaDoTempo';
import {Simbolo} from './Marca';
import {CaixaSegura, Rico} from './Texto';

const Rota: React.FC<{avanco: number; y: number}> = ({avanco, y}) => (
  <svg width={1080} height={320} style={{position: 'absolute', left: 0, top: y}}>
    <path
      d="M-20 250C180 250 200 80 400 90S620 260 780 220 900 60 1100 40"
      pathLength={1}
      fill="none"
      stroke={cor.dourado}
      strokeWidth={14}
      strokeLinecap="round"
      strokeDasharray="1"
      strokeDashoffset={1 - avanco}
    />
  </svg>
);

/** O texto já está inteiro no quadro 0: o primeiro quadro prende e serve de miniatura. */
export const Gancho: React.FC<{texto: string; duracao: number}> = ({texto, duracao}) => {
  const f = useCurrentFrame();
  const zoom = interpolate(f, [0, 7], [1.07, 1], {extrapolateRight: 'clamp'});
  const saida = interpolate(f, [duracao - 7, duracao], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  return (
    <AbsoluteFill style={{transform: `translateX(${-saida * 180}px)`, opacity: 1 - saida}}>
      <Rota avanco={interpolate(f, [0, duracao * 0.8], [0.25, 1], {extrapolateRight: 'clamp'})} y={1130} />
      <CaixaSegura
        nome="gancho"
        style={{
          position: 'absolute',
          left: area.lado,
          top: 460,
          width: area.largura,
          height: 680,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          transform: `scale(${zoom})`,
          transformOrigin: 'left center',
        }}
      >
        <div style={{fontFamily: fonte.titulo, fontWeight: 800, fontSize: 140, lineHeight: 0.98, color: cor.branco, textWrap: 'balance'}}>
          <Rico texto={texto} estilo={{color: cor.dourado}} />
        </div>
      </CaixaSegura>
    </AbsoluteFill>
  );
};

export const Encerramento: React.FC<{texto: string}> = ({texto}) => {
  const f = useCurrentFrame();
  const s = spring({frame: f, fps: FPS, config: {damping: 14, stiffness: 140}});
  const t = spring({frame: f - 5, fps: FPS, config: {damping: 200}, durationInFrames: 14});
  return (
    <AbsoluteFill>
      <Rota avanco={interpolate(f, [0, 30], [0.1, 1], {extrapolateRight: 'clamp'})} y={1180} />
      <AbsoluteFill style={{alignItems: 'center', top: 430, height: 780, textAlign: 'center'}}>
        <div style={{transform: `translateY(${(1 - s) * -90}px)`, opacity: Math.min(1, s)}}>
          <Simbolo tamanho={240} />
        </div>
        <div
          style={{
            width: area.largura,
            marginTop: 36,
            fontFamily: fonte.titulo,
            fontWeight: 800,
            fontSize: 112,
            lineHeight: 1,
            color: cor.branco,
            textWrap: 'balance',
            opacity: t,
          }}
        >
          {texto}
        </div>
        <div style={{marginTop: 40, fontFamily: fonte.texto, fontWeight: 700, fontSize: 48, color: cor.dourado, opacity: t}}>@mapadaaprovacao2</div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
