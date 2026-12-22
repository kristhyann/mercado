import React from 'react';
import {interpolateColors} from 'remotion';
import {cor, fonte} from '../tema';

/**
 * Não recebe o gabarito: só `acerto` e `erro` (0 a 1), que ficam em 0 até a revelação.
 * Assim nenhuma alternativa pode parecer diferente antes da hora.
 */
export const Alternativa: React.FC<{
  marca: string;
  texto: string;
  tamanho: number;
  entrada: number;
  acerto: number;
  erro: number;
}> = ({marca, texto, tamanho, entrada, acerto, erro}) => (
  <div
    style={{
      display: 'flex',
      alignItems: 'center',
      gap: 26,
      minHeight: 116,
      padding: '18px 28px 18px 22px',
      borderRadius: 22,
      background: interpolateColors(acerto, [0, 1], [cor.painel, cor.verdeFundo]),
      border: `3px solid ${interpolateColors(acerto, [0, 1], [cor.painelBorda, cor.verde])}`,
      opacity: entrada * (1 - 0.66 * erro),
      transform: `translateY(${(1 - entrada) * 36}px) scale(${1 + 0.025 * acerto})`,
    }}
  >
    <div style={{position: 'relative', width: 72, height: 72, flexShrink: 0}}>
      <div
        style={{
          position: 'absolute',
          inset: 11,
          borderRadius: 9,
          transform: 'rotate(45deg)',
          background: interpolateColors(acerto, [0, 1], [cor.dourado, cor.verde]),
        }}
      />
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'grid',
          placeItems: 'center',
          fontFamily: fonte.titulo,
          fontWeight: 800,
          fontSize: 42,
          color: interpolateColors(acerto, [0, 1], [cor.marinho, cor.branco]),
        }}
      >
        {marca}
      </div>
    </div>
    <div style={{flex: 1, fontFamily: fonte.texto, fontWeight: 600, fontSize: tamanho, lineHeight: 1.18, color: cor.branco}}>
      {texto}
    </div>
    <svg width={acerto * 54} height={54} viewBox="0 0 54 54" style={{opacity: acerto, flexShrink: 0}}>
      <path d="M8 28l13 13 25-28" fill="none" stroke={cor.branco} strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  </div>
);
