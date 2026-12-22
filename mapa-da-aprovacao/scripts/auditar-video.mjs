// Audita o MP4 final: node scripts/auditar-video.mjs DP-TGC-001 [video.mp4]
// Confere arquivo, imagem, som e tempos, e extrai quadros para a revisão visual (obrigatória).
import {execFile} from 'node:child_process';
import {mkdirSync, writeFileSync} from 'node:fs';
import path from 'node:path';
import {promisify} from 'node:util';
import {calcularLinhaDoTempo, FPS} from '../src/linhaDoTempo.ts';
import {propsDe, RAIZ} from './comum.mjs';

const exec = promisify(execFile);
const [id, arquivo = path.join(RAIZ, 'entregas', id, `${id}.mp4`)] = process.argv.slice(2);
const props = propsDe(id);
const t = calcularLinhaDoTempo(props);
const quadros = path.join(path.dirname(arquivo), 'quadros');
mkdirSync(quadros, {recursive: true});
const ff = (args, opt = {}) => exec('ffmpeg', ['-hide_banner', '-nostdin', ...args], {maxBuffer: 1 << 28, ...opt});
const seg = (f) => ((f + 0.5) / FPS).toFixed(4);
const linhas = [];
const ok = (nome, passou, detalhe) => linhas.push({nome, passou: Boolean(passou), detalhe: String(detalhe)});

// Fração de pixels no verde da resposta certa (cartão e borda).
const verde = async (f) => {
  const {stdout: b} = await ff(['-v', 'error', '-ss', seg(f), '-i', arquivo, '-frames:v', '1', '-vf', 'scale=270:480', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], {encoding: 'buffer'});
  if (b.length !== 270 * 480 * 3) throw new Error(`quadro ${f} ilegível`);
  let n = 0;
  for (let i = 0; i < b.length; i += 3) if (b[i + 1] > 70 && b[i + 1] > b[i] * 1.8 && b[i + 1] > b[i + 2] * 1.25) n++;
  return n / (270 * 480);
};

const pontos = {
  '01-primeiro': 0,
  '02-gancho': t.gancho.duracao >> 1,
  '03-leitura': t.contagem.inicio - 2,
  '04-contagem-10': t.contagem.inicio + 15,
  '05-contagem-5': t.contagem.inicio + 165,
  '06-contagem-1': t.revelacao.inicio - 2,
  '07-resposta': t.revelacao.inicio + 40,
  ...Object.fromEntries(t.passos.map((p, i) => [`08-explicacao-${i + 1}`, p.inicio + p.duracao - 6])),
  '09-fim': t.total - 5,
};
// Amostra um quadro por segundo antes da revelação.
const antes = Array.from({length: Math.floor(t.revelacao.inicio / FPS)}, (_, i) => i * FPS + 15);
antes.push(t.revelacao.inicio - 1);

const [sonda, analise, verdes, depois] = await Promise.all([
  exec('ffprobe', ['-v', 'error', '-count_frames', '-show_streams', '-show_format', '-of', 'json', arquivo], {maxBuffer: 1 << 26}),
  ff(['-xerror', '-i', arquivo, '-vf', 'blackdetect=d=0.05:pix_th=0.02', '-af', 'ebur128=peak=true', '-f', 'null', '-']),
  (async () => {
    const r = [];
    for (let i = 0; i < antes.length; i += 4) r.push(...(await Promise.all(antes.slice(i, i + 4).map(verde))));
    return Math.max(...r);
  })(),
  verde(t.revelacao.inicio + 40),
  ...Object.entries(pontos).map(([n, f]) => ff(['-v', 'error', '-y', '-ss', seg(f), '-i', arquivo, '-frames:v', '1', path.join(quadros, `${n}.png`)])),
]);

const info = JSON.parse(sonda.stdout);
const v = info.streams.find((s) => s.codec_type === 'video');
const a = info.streams.find((s) => s.codec_type === 'audio');
const n = Number(v.nb_read_frames);
const dur = Number(info.format.duration);
ok('Vídeo H.264, 1080x1920, 30 FPS', v.codec_name === 'h264' && v.width === 1080 && v.height === 1920 && v.r_frame_rate === '30/1', `${v.codec_name} ${v.width}x${v.height} ${v.r_frame_rate}`);
ok('Cor yuv420p', v.pix_fmt === 'yuv420p', v.pix_fmt);
ok('Áudio AAC', a?.codec_name === 'aac', a ? `${a.codec_name} ${a.sample_rate} Hz` : 'sem áudio');
ok('Quadros iguais ao planejado', n === t.total, `${n} de ${t.total}`);
ok('Áudio e vídeo com a mesma duração', a && Math.abs(Number(a.duration) - Number(v.duration)) < 0.15, `${a?.duration} s / ${v.duration} s`);
ok('Arquivo decodifica inteiro sem erro', true, `${(info.format.size / 1e6).toFixed(1)} MB`);
ok('Sem quadro preto', !/black_start/.test(analise.stderr), (analise.stderr.match(/black_start\S+/g) ?? ['nenhum']).join(' '));
const pico = Number(analise.stderr.match(/Peak:\s+(-?[\d.]+) dBFS/g)?.at(-1)?.match(/-?[\d.]+/)?.[0] ?? NaN);
const lufs = Number(analise.stderr.match(/I:\s+(-?[\d.]+) LUFS/g)?.at(-1)?.match(/-?[\d.]+/)?.[0] ?? NaN);
ok('Som sem estouro (pico até -1 dBTP)', pico <= -1, `${pico} dBTP, ${lufs} LUFS`);
ok('Contagem de 10 s', t.contagem.duracao === 300, `${t.contagem.duracao / FPS} s planejados; conferir 04, 05 e 06`);
ok('Nenhum verde antes da revelação', verdes < 0.002, `máximo ${(verdes * 100).toFixed(2)}% em ${antes.length} quadros`);
ok('Verde na revelação', depois > 0.02, `${(depois * 100).toFixed(1)}%`);
ok('Duração adequada (até 60 s)', dur >= 20 && dur <= 60, `${dur.toFixed(1)} s`);

const falhas = linhas.filter((l) => !l.passou).length;
const md = `# Auditoria de ${id}\n\nArquivo: \`${path.basename(arquivo)}\` · ${new Date().toISOString().slice(0, 10)}\n\n${linhas.map((l) => `- ${l.passou ? 'OK' : 'FALHA'} — ${l.nome}: ${l.detalhe}`).join('\n')}\n\n**Revisão humana ou visual dos quadros:** pendente (textos, sobreposição, português, gabarito × explicação, cronômetro).\n`;
writeFileSync(path.join(path.dirname(arquivo), 'auditoria.md'), md);
console.log(md);
process.exit(falhas ? 1 : 0);
