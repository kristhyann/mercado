// Etapas 4 e 5. Renderiza e audita (só com roteiro aprovado e áudio do usuário): node scripts/produzir.mjs DP-TGC-001 [pasta de saída]
import {renderMedia, selectComposition} from '@remotion/renderer';
import {spawnSync} from 'node:child_process';
import {mkdirSync} from 'node:fs';
import path from 'node:path';
import {abrir, empacotar, exigirLiberacao, navegador, propsDe, quadro, RAIZ} from './comum.mjs';

const [id, pasta = path.join(RAIZ, 'entregas', id ?? '')] = process.argv.slice(2);
if (!id) throw new Error('Informe o identificador da questão.');
exigirLiberacao(id);
const props = propsDe(id);
mkdirSync(pasta, {recursive: true});
const mp4 = path.join(pasta, `${id}.mp4`);
const [serveUrl, browser] = await Promise.all([empacotar(), abrir()]);
const comum = {serveUrl, inputProps: props, puppeteerInstance: browser, browserExecutable: navegador};
await renderMedia({
  ...comum,
  composition: await selectComposition({...comum, id: 'Quiz'}),
  codec: 'h264', audioCodec: 'aac', audioBitrate: '192k', crf: 18, pixelFormat: 'yuv420p', colorSpace: 'bt709',
  imageFormat: 'jpeg', jpegQuality: 95, enforceAudioTrack: true, concurrency: 4, outputLocation: mp4,
});
await quadro({serveUrl, browser, id: 'Capa', props, saida: path.join(pasta, 'capa.png')});
await browser.close({silent: true});
process.exit(spawnSync('node', [path.join(RAIZ, 'scripts/auditar-video.mjs'), id, mp4], {stdio: 'inherit'}).status ?? 1);
