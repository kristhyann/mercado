import React from 'react';
import {Composition, Still} from 'remotion';
import banco from '../banco/questoes.json';
import {Capa} from './Capa';
import {Quiz} from './Quiz';
import {FPS, calcularLinhaDoTempo} from './linhaDoTempo';
import type {PropsQuiz, Questao} from './tipos';

const padrao: PropsQuiz = {questao: banco[0] as Questao, narracao: null};

export const Raiz: React.FC = () => (
  <>
    <Composition
      id="Quiz"
      component={Quiz}
      width={1080}
      height={1920}
      fps={FPS}
      durationInFrames={1}
      defaultProps={padrao}
      calculateMetadata={({props}) => ({durationInFrames: calcularLinhaDoTempo(props).total})}
    />
    <Still id="Capa" component={Capa} width={1080} height={1920} defaultProps={padrao} />
  </>
);
