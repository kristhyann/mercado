// Registra a aprovação do roteiro. Rodar SOMENTE depois que o usuário aprovar de forma expressa.
// node scripts/aprovar.mjs DP-TGC-001
import {writeFileSync} from 'node:fs';
import path from 'node:path';
import {assinatura, ler, propsDe, RAIZ} from './comum.mjs';

const id = process.argv[2];
const {questao} = propsDe(id);
const aprovacoes = ler('banco/aprovacoes.json');
aprovacoes[id] = {data: new Date().toISOString().slice(0, 10), assinatura: assinatura(questao)};
writeFileSync(path.join(RAIZ, 'banco/aprovacoes.json'), JSON.stringify(aprovacoes, null, 1));
console.log(`${id}: roteiro aprovado. Próximo passo: aguardar o áudio do ElevenLabs.`);
