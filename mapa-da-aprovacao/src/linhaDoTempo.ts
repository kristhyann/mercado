import type {PropsQuiz} from './tipos';

export const FPS = 30;
/** Regra da marca: exatamente 10 segundos. Não alterar. */
export const QUADROS_CONTAGEM = 10 * FPS;

export type Fase = {inicio: number; duracao: number};
export type LinhaDoTempo = {
  gancho: Fase;
  questao: Fase;
  contagem: Fase;
  revelacao: Fase;
  explicacao: Fase;
  passos: Fase[];
  fim: Fase;
  total: number;
};

/** Quadros entre o início da cena e o início da fala. */
export const ENTRADA_FALA = 4;

const palavras = (t: string) => t.trim().split(/\s+/).length;
const q = (s: number) => Math.round(s * FPS);

/** Única fonte dos tempos do vídeo: a cena, a narração, a auditoria e os testes usam esta função. */
export const calcularLinhaDoTempo = ({questao, narracao}: PropsQuiz): LinhaDoTempo => {
  // Com narração, a fala manda no tempo; as estimativas de leitura só valem para testes sem áudio.
  const cena = (nome: string, folga: number, minimo: number, leitura: number) => {
    const fala = narracao?.trechos[nome]?.duracao;
    return q(Math.max(minimo, fala === undefined ? leitura : fala + folga));
  };
  const leitura = palavras(questao.enunciado) + questao.alternativas.reduce((n, a) => n + palavras(a.texto), 0);

  const dGancho = cena('gancho', 0.2, 2, 2);
  const dQuestao = cena('questao', 0.5, 4, leitura / 3.3 + 1);
  const dRevelacao = cena('resposta', 0.6, 2, 2);
  const dPassos = questao.explicacao.map((e, i) => cena(`passo${i}`, 0.4, 2.5, palavras(e.texto) / 3.6 + 0.8));
  const dFim = cena('fim', 0.8, 2.5, 2.5);

  let t = 0;
  const fase = (duracao: number): Fase => {
    const f = {inicio: t, duracao};
    t += duracao;
    return f;
  };
  const gancho = fase(dGancho);
  const faseQuestao = fase(dQuestao);
  const contagem = fase(QUADROS_CONTAGEM);
  const revelacao = fase(dRevelacao);
  const passos = dPassos.map(fase);
  const explicacao = {inicio: passos[0].inicio, duracao: dPassos.reduce((a, b) => a + b, 0)};
  const fim = fase(dFim);
  return {gancho, questao: faseQuestao, contagem, revelacao, explicacao, passos, fim, total: t};
};
