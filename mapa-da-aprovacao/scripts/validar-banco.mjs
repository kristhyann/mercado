// Regras objetivas do banco. Não substitui a revisão jurídica.
import {readFileSync} from 'node:fs';
import path from 'node:path';

const raiz = path.resolve(import.meta.dirname, '..');
const ler = (f) => JSON.parse(readFileSync(path.join(raiz, 'banco', f), 'utf8'));
const banco = ler('questoes.json');
const historico = ler('historico.json');
const erros = [];
const avisos = [];
const vistos = {id: new Set(), enunciado: new Set(), gancho: new Set()};
const letras = {};
const limpo = (t) => t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

for (const q of banco) {
  const e = (m) => erros.push(`${q.id}: ${m}`);
  for (const c of ['id', 'origem', 'disciplina', 'assunto', 'subassunto', 'dificuldade', 'formato', 'gancho', 'enunciado', 'gabarito', 'conceito', 'encerramento', 'fundo'])
    if (!q[c]) e(`campo vazio: ${c}`);
  if (!q.referencias?.length) e('sem referência');
  if (!['facil', 'intermediaria', 'avancada'].includes(q.dificuldade)) e('dificuldade inválida');
  for (const c of Object.keys(vistos)) {
    const v = limpo(q[c] ?? '');
    if (vistos[c].has(v)) e(`${c} repetido`);
    vistos[c].add(v);
  }
  const ce = q.formato === 'certo_errado';
  const esperadas = ce ? 'CE' : 'ABCDE'.slice(0, q.alternativas.length);
  if (q.alternativas.map((a) => a.letra).join('') !== esperadas) e('letras fora de ordem');
  if (!ce && ![4, 5].includes(q.alternativas.length)) e('múltipla escolha deve ter 4 alternativas (ou 5, simulando a banca)');
  if (!esperadas.includes(q.gabarito)) e('gabarito fora das alternativas');
  if (new Set(q.alternativas.map((a) => limpo(a.texto))).size !== q.alternativas.length) e('alternativas iguais');
  if (q.alternativas.some((a) => a.texto.includes('*'))) e('destaque dentro de alternativa entrega resposta');
  if ([q.gancho, q.enunciado, ...q.explicacao.map((x) => x.texto)].some((t) => t.split('*').length % 2 === 0)) e('asterisco sem par');
  if (q.explicacao.length < 2 || q.explicacao.length > 4) e('explicação deve ter de 2 a 4 passos');
  if (q.explicacao[0]?.tipo !== 'porque') e('explicação deve começar pelo porquê');
  if (!ce) {
    letras[q.gabarito] = (letras[q.gabarito] ?? 0) + 1;
    const certa = q.alternativas.find((a) => a.letra === q.gabarito)?.texto.length ?? 0;
    const outras = q.alternativas.filter((a) => a.letra !== q.gabarito).map((a) => a.texto.length);
    if (certa > Math.max(...outras) * 1.25) avisos.push(`${q.id}: a correta é bem mais longa que as demais`);
    if (certa * 1.8 < Math.min(...outras)) avisos.push(`${q.id}: a correta é bem mais curta que as demais`);
  }
}
const cont = ['A', 'B', 'C', 'D'].map((l) => letras[l] ?? 0);
if (Math.max(...cont) - Math.min(...cont) > 2) avisos.push(`letras desequilibradas: A B C D = ${cont.join(' ')}`);
for (const h of historico) if (!vistos.id.has(limpo(h.id))) erros.push(`histórico cita ${h.id}, que não existe`);

console.log(`${banco.length} questões | letras A B C D = ${cont.join(' ')} | ${historico.length} vídeos no histórico`);
avisos.forEach((a) => console.log('AVISO', a));
erros.forEach((x) => console.log('ERRO ', x));
process.exit(erros.length ? 1 : 0);
