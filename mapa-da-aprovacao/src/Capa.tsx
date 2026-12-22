import React from 'react';
import {AbsoluteFill} from 'remotion';
import {Fundo} from './componentes/Fundo';
import {Simbolo} from './componentes/Marca';
import {CaixaSegura, Rico} from './componentes/Texto';
import {area, carregarFontes, cor, fonte} from './tema';
import type {PropsQuiz} from './tipos';

carregarFontes();

/** O conteúdo cabe no corte central 3:4 da grade do perfil (y de 240 a 1680). */
export const Capa: React.FC<PropsQuiz> = ({questao}) => (
  <AbsoluteFill>
    <Fundo tipo={questao.fundo} />
    <div style={{position: 'absolute', left: area.lado, top: 330, display: 'flex', alignItems: 'center', gap: 24}}>
      <Simbolo tamanho={130} />
      <div style={{fontFamily: fonte.titulo, fontWeight: 700, fontSize: 54, lineHeight: 1.08, color: cor.branco}}>
        Mapa da Aprovação
        <div style={{color: cor.dourado, fontWeight: 600}}>{questao.disciplina}</div>
      </div>
    </div>
    <CaixaSegura
      nome="capa"
      style={{position: 'absolute', left: area.lado, top: 530, width: area.largura, height: 760, display: 'flex', flexDirection: 'column', justifyContent: 'center'}}
    >
      <div style={{fontFamily: fonte.titulo, fontWeight: 800, fontSize: 158, lineHeight: 0.96, color: cor.branco, textWrap: 'balance'}}>
        <Rico texto={questao.gancho} estilo={{color: cor.dourado}} />
      </div>
    </CaixaSegura>
    <div
      style={{
        position: 'absolute',
        left: area.lado,
        top: 1370,
        maxWidth: area.largura,
        boxSizing: 'border-box',
        padding: '24px 36px',
        borderRadius: 22,
        background: cor.dourado,
        color: cor.marinho,
        fontFamily: fonte.titulo,
        fontWeight: 700,
        fontSize: 58,
        lineHeight: 1.08,
      }}
    >
      {questao.subassunto}
    </div>
  </AbsoluteFill>
);
