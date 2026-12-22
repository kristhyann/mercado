import React from 'react';
import {area, cor, fonte} from '../tema';

/** Símbolo: placa de advertência (losango) com o pino de mapa. */
export const Simbolo: React.FC<{tamanho: number}> = ({tamanho}) => (
  <svg width={tamanho} height={tamanho} viewBox="0 0 100 100">
    <rect x="18" y="18" width="64" height="64" rx="10" fill={cor.dourado} transform="rotate(45 50 50)" />
    <path d="M50 24c-12 0-21 9-21 21 0 15 21 33 21 33s21-18 21-33c0-12-9-21-21-21z" fill={cor.marinho} />
    <path d="M41 45l7 7 12-14" fill="none" stroke={cor.dourado} strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const Cabecalho: React.FC<{assunto: string}> = ({assunto}) => (
  <div
    style={{
      position: 'absolute',
      top: area.topo,
      left: area.lado,
      width: area.largura,
      height: 72,
      display: 'flex',
      alignItems: 'center',
      gap: 16,
      fontFamily: fonte.titulo,
    }}
  >
    <Simbolo tamanho={72} />
    <div style={{lineHeight: 1.1}}>
      <div style={{color: cor.branco, fontSize: 34, fontWeight: 700}}>Mapa da Aprovação</div>
      <div style={{color: cor.dourado, fontSize: 28, fontWeight: 600}}>{assunto}</div>
    </div>
  </div>
);
