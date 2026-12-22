import {bundle} from '@remotion/bundler';
import {openBrowser, renderStill, selectComposition} from '@remotion/renderer';
import {createHash} from 'node:crypto';
import {existsSync, readFileSync} from 'node:fs';
import path from 'node:path';

export const RAIZ = path.resolve(import.meta.dirname, '..');
export const ler = (rel) => JSON.parse(readFileSync(path.join(RAIZ, rel), 'utf8'));
export const banco = () => ler('banco/questoes.json');

const local = '/opt/pw-browsers/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell';
/** Usa o Chrome do ambiente quando existe; senão o Remotion baixa o dele. */
export const navegador = process.env.CHROME_REMOTION ?? (existsSync(local) ? local : null);

export const propsDe = (id) => {
  const questao = banco().find((q) => q.id === id);
  if (!questao) throw new Error(`Questão ${id} não existe no banco.`);
  const n = `public/audio/${id}/narracao.json`;
  return {questao, narracao: existsSync(path.join(RAIZ, n)) ? ler(n) : null};
};

/** Muda se qualquer texto do roteiro mudar: aprovação antiga deixa de valer. */
export const assinatura = (q) =>
  createHash('sha256')
    .update(JSON.stringify([q.gancho, q.enunciado, q.alternativas, q.gabarito, q.explicacao, q.encerramento]))
    .digest('hex')
    .slice(0, 16);

/** Trava do fluxo obrigatório: roteiro aprovado e áudio do usuário importado. */
export const exigirLiberacao = (id) => {
  const {questao, narracao} = propsDe(id);
  const aprovado = ler('banco/aprovacoes.json')[id];
  if (!aprovado) throw new Error(`${id}: roteiro ainda não aprovado pelo usuário.`);
  if (aprovado.assinatura !== assinatura(questao)) throw new Error(`${id}: o roteiro mudou depois da aprovação. Aprovar de novo.`);
  if (!narracao?.sha256) throw new Error(`${id}: falta importar o áudio enviado pelo usuário.`);
};

export const empacotar = () => bundle({entryPoint: path.join(RAIZ, 'src/index.ts'), publicDir: path.join(RAIZ, 'public')});
export const abrir = () => openBrowser('chrome', {browserExecutable: navegador});

export const quadro = async ({serveUrl, browser, id, props, frame = 0, saida, escala = 1}) => {
  const comum = {serveUrl, inputProps: props, puppeteerInstance: browser, browserExecutable: navegador};
  const composition = await selectComposition({...comum, id});
  await renderStill({...comum, composition, frame, output: saida, scale: escala, imageFormat: 'png'});
};

/** Executa tarefas com no máximo `n` ao mesmo tempo. */
export const emParalelo = async (tarefas, n = 4) => {
  const fila = [...tarefas];
  await Promise.all(Array.from({length: n}, async () => {
    while (fila.length) await fila.shift()();
  }));
};
