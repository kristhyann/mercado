// Testa o modelo com todo o banco, sem produzir vídeo. node scripts/testar-modelo.mjs [pasta de saída] [ID ...]
// 1) texto que não cabe ou fonte ausente derruba a renderização; 2) trocar o gabarito não pode mudar
// nenhum pixel antes da revelação; 3) a contagem tem 300 quadros e mostra 10, 9 ... 1.
import {mkdirSync, readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {calcularLinhaDoTempo} from '../src/linhaDoTempo.ts';
import {abrir, banco, emParalelo, empacotar, propsDe, quadro} from './comum.mjs';

const saida = path.resolve(process.argv[2] ?? path.join(tmpdir(), 'mapa-teste'));
mkdirSync(saida, {recursive: true});
const [serveUrl, browser] = await Promise.all([empacotar(), abrir()]);
const falhas = [];
const tarefas = [];
const p = (n) => path.join(saida, n);

const ids = process.argv.slice(3);
for (const {id} of banco().filter((x) => !ids.length || ids.includes(x.id))) {
  const props = propsDe(id);
  const t = calcularLinhaDoTempo(props);
  if (t.contagem.duracao !== 300 || t.revelacao.inicio - t.contagem.inicio !== 300) falhas.push(`${id}: contagem diferente de 10 s`);
  const pontos = {
    '1gancho': 0,
    '1meio': t.questao.inicio + Math.round(t.questao.duracao * 0.62),
    '2leitura': t.contagem.inicio - 1,
    '3contagem': t.contagem.inicio + 150,
    '4resposta': t.revelacao.inicio + 40,
    '4passo': t.passos[1].inicio + (t.passos[1].duracao >> 1),
    '5explicacao': t.explicacao.inicio + t.explicacao.duracao - 1,
    '6fim': t.total - 5,
  };
  const tentar = (rotulo, fn) => tarefas.push(() => fn().catch((e) => falhas.push(`${id} ${rotulo}: ${e.message.split('\n')[0]}`)));
  for (const [n, frame] of Object.entries(pontos))
    tentar(n, () => quadro({serveUrl, browser, id: 'Quiz', props, frame, saida: p(`${id}-${n}.png`), escala: 0.5}));
  tentar('capa', () => quadro({serveUrl, browser, id: 'Capa', props, saida: p(`${id}-7capa.png`), escala: 0.5}));
  tentar('vazamento', async () => {
    const outra = props.questao.alternativas.find((a) => a.letra !== props.questao.gabarito).letra;
    const trocado = {...props, questao: {...props.questao, gabarito: outra}};
    const frame = t.revelacao.inicio - 1;
    const [a, b] = [p(`${id}-v1.png`), p(`${id}-v2.png`)];
    await quadro({serveUrl, browser, id: 'Quiz', props, frame, saida: a, escala: 0.5});
    await quadro({serveUrl, browser, id: 'Quiz', props: trocado, frame, saida: b, escala: 0.5});
    if (!readFileSync(a).equals(readFileSync(b))) throw new Error('o gabarito altera a imagem antes da revelação');
  });
}
await emParalelo(tarefas, 4);
await browser.close({silent: true});
falhas.forEach((f) => console.log('FALHA', f));
console.log(`${tarefas.length} verificações, ${falhas.length} falhas. Imagens em ${saida}`);
process.exit(falhas.length ? 1 : 0);
