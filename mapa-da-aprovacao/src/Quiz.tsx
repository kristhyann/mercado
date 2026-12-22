import React from 'react';
import {AbsoluteFill, Audio, Sequence, interpolate, spring, staticFile, useCurrentFrame} from 'remotion';
import {Alternativa} from './componentes/Alternativa';
import {Encerramento, Gancho} from './componentes/Aberturas';
import {Cronometro} from './componentes/Cronometro';
import {Explicacao} from './componentes/Explicacao';
import {Fundo} from './componentes/Fundo';
import {Cabecalho} from './componentes/Marca';
import {CaixaSegura, Rico} from './componentes/Texto';
import {ENTRADA_FALA, FPS, calcularLinhaDoTempo, type LinhaDoTempo} from './linhaDoTempo';
import {area, carregarFontes, cor, fonte} from './tema';
import type {PropsQuiz, Questao, Trecho} from './tipos';

carregarFontes();

const limite = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;

/** Uma escala única para toda a questão: nenhuma alternativa recebe letra diferente das outras. */
const escala = (q: Questao) => {
  const n = q.enunciado.length + q.alternativas.reduce((s, a) => s + a.texto.length, 0) + q.alternativas.length * 14;
  if (n <= 210) return {enunciado: 60, alternativa: 48, vao: 24};
  if (n <= 330) return {enunciado: 52, alternativa: 44, vao: 20};
  return {enunciado: 46, alternativa: 42, vao: 18};
};

const CenaQuestao: React.FC<{questao: Questao; tempo: LinhaDoTempo; fala?: Trecho}> = ({questao, tempo, fala}) => {
  const f = useCurrentFrame();
  const e = escala(questao);
  const iContagem = tempo.contagem.inicio - tempo.questao.inicio;
  const iRevelacao = tempo.revelacao.inicio - tempo.questao.inicio;
  const fim = iRevelacao + tempo.revelacao.duracao;
  const revelou = f >= iRevelacao;
  const r = revelou ? spring({frame: f - iRevelacao, fps: FPS, config: {damping: 16, stiffness: 160}}) : 0;
  const saida = interpolate(f, [fim - 8, fim], [0, 1], limite);
  const entra = spring({frame: f, fps: FPS, config: {damping: 200}, durationInFrames: 14});
  return (
    <AbsoluteFill style={{opacity: 1 - saida, transform: `translateY(${-saida * 60}px)`}}>
      <CaixaSegura
        nome={`questão ${questao.id}`}
        style={{
          position: 'absolute',
          left: area.lado - 20,
          top: 310,
          width: area.largura + 40,
          height: 1050,
          padding: '10px 20px',
          boxSizing: 'border-box',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
        }}
      >
        <div
          style={{
            fontFamily: fonte.texto,
            fontWeight: 500,
            fontSize: e.enunciado,
            lineHeight: 1.24,
            color: cor.branco,
            marginBottom: e.vao * 2,
            opacity: entra,
            transform: `translateY(${(1 - entra) * 30}px)`,
          }}
        >
          <Rico
            texto={questao.enunciado}
            estilo={{color: cor.dourado}}
            tempos={fala?.palavras}
            agora={(f - ENTRADA_FALA) / FPS}
          />
        </div>
        <div style={{display: 'flex', flexDirection: 'column', gap: e.vao}}>
          {questao.alternativas.map((a, i) => {
            // Com narração, cada alternativa entra quando é lida.
            const lida = fala?.alternativas?.[i];
            const em = lida === undefined ? 8 + i * 5 : Math.max(8, Math.round(lida * FPS));
            const correta = revelou && a.letra === questao.gabarito;
            return (
              <Alternativa
                key={a.letra}
                marca={a.letra}
                texto={a.texto}
                tamanho={e.alternativa}
                entrada={spring({frame: f - em, fps: FPS, config: {damping: 200}, durationInFrames: 14})}
                acerto={correta ? Math.min(1, r) : 0}
                erro={revelou && !correta ? Math.min(1, r) : 0}
              />
            );
          })}
        </div>
      </CaixaSegura>
      <Cronometro
        quadro={f < iContagem ? null : f - iContagem}
        opacidade={interpolate(f, [6, 18], [0, 1], limite) * interpolate(f, [iRevelacao, iRevelacao + 5], [1, 0], limite)}
      />
      {revelou ? (
        <div
          style={{
            position: 'absolute',
            top: 1400,
            width: 1080,
            textAlign: 'center',
            fontFamily: fonte.titulo,
            fontWeight: 800,
            fontSize: 96,
            color: cor.branco,
            opacity: Math.min(1, r),
            transform: `scale(${0.85 + 0.15 * r})`,
          }}
        >
          {questao.formato === 'certo_errado'
            ? `Gabarito: ${questao.gabarito === 'C' ? 'certo' : 'errado'}`
            : `Gabarito: letra ${questao.gabarito}`}
        </div>
      ) : null}
    </AbsoluteFill>
  );
};

const Som: React.FC<{em: number; nome: string; volume: number}> = ({em, nome, volume}) => (
  <Sequence from={em} durationInFrames={45} name={nome}>
    <Audio src={staticFile(`sons/${nome}.wav`)} volume={volume} />
  </Sequence>
);

export const Quiz: React.FC<PropsQuiz> = ({questao, narracao}) => {
  const tempo = calcularLinhaDoTempo({questao, narracao});
  const f = useCurrentFrame();
  const falas: [string, number][] = [
    ['gancho', ENTRADA_FALA],
    ['questao', tempo.questao.inicio + ENTRADA_FALA],
    ['convite', tempo.contagem.inicio + 8],
    ['resposta', tempo.revelacao.inicio + ENTRADA_FALA],
    ...tempo.passos.map((p, i): [string, number] => [`passo${i}`, p.inicio + ENTRADA_FALA]),
    ['fim', tempo.fim.inicio + ENTRADA_FALA],
  ];
  return (
    <AbsoluteFill style={{backgroundColor: cor.marinhoFundo}}>
      <Fundo tipo={questao.fundo} />
      {f < tempo.fim.inicio ? <Cabecalho assunto={questao.disciplina} /> : null}
      <Sequence durationInFrames={tempo.gancho.duracao} name="gancho">
        <Gancho texto={questao.gancho} duracao={tempo.gancho.duracao} />
      </Sequence>
      <Sequence
        from={tempo.questao.inicio}
        durationInFrames={tempo.questao.duracao + tempo.contagem.duracao + tempo.revelacao.duracao}
        name="questão"
      >
        <CenaQuestao questao={questao} tempo={tempo} fala={narracao?.trechos.questao} />
      </Sequence>
      <Sequence from={tempo.explicacao.inicio} durationInFrames={tempo.explicacao.duracao} name="explicação">
        <Explicacao questao={questao} tempo={tempo} narracao={narracao} />
      </Sequence>
      <Sequence from={tempo.fim.inicio} durationInFrames={tempo.fim.duracao} name="fim">
        <Encerramento texto={questao.encerramento} />
      </Sequence>

      <Som em={0} nome="abertura" volume={0.5} />
      <Som em={tempo.questao.inicio} nome="passagem" volume={0.35} />
      {Array.from({length: 10}, (_, i) => (
        <Som key={i} em={tempo.contagem.inicio + i * FPS} nome={i >= 7 ? 'tique-final' : 'tique'} volume={0.4} />
      ))}
      <Som em={tempo.revelacao.inicio} nome="acerto" volume={0.6} />
      {tempo.passos.map((p) => (
        <Som key={p.inicio} em={p.inicio} nome="passagem" volume={0.3} />
      ))}
      <Som em={tempo.fim.inicio} nome="abertura" volume={0.4} />
      {falas.map(([nome, em]) =>
        narracao?.trechos[nome] ? (
          <Sequence key={nome} from={em} name={`fala ${nome}`}>
            <Audio src={staticFile(narracao.trechos[nome].arquivo)} />
          </Sequence>
        ) : null,
      )}
    </AbsoluteFill>
  );
};
