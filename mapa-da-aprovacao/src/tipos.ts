export type Letra = 'A' | 'B' | 'C' | 'D' | 'E';
export type TipoTela = 'porque' | 'pegadinha' | 'fundamento' | 'macete';
export type Fundo = 'contorno' | 'ruas' | 'bussola';

// `type` (não `interface`): o Remotion exige props compatíveis com Record<string, unknown>.
export type Questao = {
  id: string;
  disciplina: string;
  assunto: string;
  subassunto: string;
  dificuldade: string;
  formato: string;
  /** *asteriscos* marcam destaque dourado (gancho) ou negrito (enunciado). */
  gancho: string;
  enunciado: string;
  alternativas: {letra: Letra; texto: string}[];
  gabarito: Letra;
  conceito: string;
  explicacao: {tipo: TipoTela; texto: string}[];
  encerramento: string;
  fundo: Fundo;
};

/** Gerado por scripts/importar-audio.py a partir do áudio do usuário. Tempos em segundos, relativos ao trecho. */
export type Trecho = {arquivo: string; duracao: number; palavras?: number[]; alternativas?: number[]};
export type Narracao = {trechos: Record<string, Trecho>};

export type PropsQuiz = {questao: Questao; narracao: Narracao | null};
