// uso:
//   node render.js <pasta> check                 → varre TODOS os quadros sem desenhar e procura falhas (rodar antes de qualquer render)
//   node render.js <pasta> test t1,t2,...        → quadros de teste (JPG 80) em <pasta>/teste
//   node render.js <pasta> full <workers>        → render completo (JPG 97) em <pasta>/quadros, continua de onde parou
//   node render.js <pasta> clean <t> <saida.jpg> → quadro limpo, sem textos HTML nem marca d'água (base da capa)
// Sai com código 1 se houver erro: o render completo nunca termina "pronto" com quadros faltando.
const { chromium } = require('playwright'); const http = require('http'); const fs = require('fs'); const path = require('path');
const ROOT = path.resolve(__dirname, '..'); const dir = process.argv[2]; const mode = process.argv[3] || 'full';
const name = path.basename(path.resolve(dir));
const types = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html', '.json': 'application/json', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.glb': 'model/gltf-binary' };
const srv = http.createServer((q, s) => { const p = path.join(ROOT, decodeURIComponent(q.url.split('?')[0])); if (!p.startsWith(ROOT)) { s.writeHead(403); s.end(); return; } fs.readFile(p, (e, d) => { if (e) { s.writeHead(404); s.end(); return; } s.writeHead(200, { 'Content-Type': types[path.extname(p)] || 'application/octet-stream' }); s.end(d); }); });
const FPS = +(process.env.FPS || 30);
let failed = false; const fail = m => { failed = true; console.log('ERRO', m); };

srv.listen(0, async () => {
  const port = srv.address().port; const url = `http://localhost:${port}/${name}/scene.html`;
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const pageErrors = [];
  const open = async (init) => {
    const pg = await b.newPage({ viewport: { width: +(process.env.VW || 1080), height: +(process.env.VH || 1920) }, deviceScaleFactor: +(process.env.DSF || 1) });
    pg.on('console', m => { if (m.type() === 'error') { pageErrors.push(m.text()); console.log('ERR', m.text()); } });
    pg.on('pageerror', e => { pageErrors.push(e.message); console.log('PAGEERR', e.message); });
    pg.on('requestfailed', r => console.log('FALHOU CARREGAR', r.url()));
    pg.on('response', r => { if (r.status() >= 400) { pageErrors.push('404 ' + r.url()); console.log('NÃO ACHEI', r.url()); } });
    // mesma semente em todas as abas: Math.random fora de draw() gera a mesma cena em todos os workers
    await pg.addInitScript(() => { let s = 12345; Math.random = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; });
    if (init) await pg.addInitScript(init);
    await pg.goto(url); await pg.waitForFunction('window.ready', null, { timeout: 120000 });
    return pg;
  };
  const drawAt = async (pg, t) => { await pg.evaluate(t => { window.draw(t); }, t); };
  try {
    if (mode === 'check') await check(await open(() => { window.__NO_RENDER = true; }));
    else if (mode === 'test') {
      const pg = await open(); const ts = process.argv[4].split(',').map(Number); const out = path.join(dir, 'teste'); fs.mkdirSync(out, { recursive: true });
      for (const t of ts) { try { await drawAt(pg, t); await pg.screenshot({ path: path.join(out, `t_${t.toFixed(2).padStart(8, '0')}.jpg`), type: 'jpeg', quality: 80 }); } catch (e) { fail(`quadro ${t}s: ${e.message.split('\n')[0]}`); } }
      fs.writeFileSync(path.join(dir, 'eventos.json'), JSON.stringify(await pg.evaluate('window.EVENTS || []')));
    } else if (mode === 'clean') {
      const pg = await open(); await pg.addStyleTag({ content: '.o,#wm,#cap{display:none!important}' });
      const t = +process.argv[4]; const out = process.argv[5] || path.join(dir, 'capa_base.jpg');
      await drawAt(pg, t); await pg.screenshot({ path: out, type: 'jpeg', quality: 97 }); console.log('quadro limpo:', out);
    } else if (mode === 'full') {
      const nw = +process.argv[4] || 3; const pg0 = await open(); const dur = await pg0.evaluate('window.DURATION');
      if (!(dur > 0)) throw new Error('window.DURATION não definido');
      fs.writeFileSync(path.join(dir, 'eventos.json'), JSON.stringify(await pg0.evaluate('window.EVENTS || []')));
      const N = Math.ceil(dur * FPS); const out = path.join(dir, 'quadros'); fs.mkdirSync(out, { recursive: true });
      for (const f of fs.readdirSync(out)) if (f.endsWith('.tmp')) fs.unlinkSync(path.join(out, f)); // restos de um render interrompido
      const pages = [pg0]; for (let i = 1; i < nw; i++) pages.push(await open());
      let done = 0; const t0 = Date.now(); let stop = false;
      await Promise.all(pages.map(async (pg, w) => {
        for (let f = w; f < N && !stop; f += nw) {
          const fp = path.join(out, `f_${String(f).padStart(5, '0')}.jpg`); if (fs.existsSync(fp)) { done++; continue; }
          let ok = false;
          for (let tent = 0; tent < 2 && !ok; tent++) {
            try { await drawAt(pg, f / FPS); await pg.screenshot({ path: fp + '.tmp', type: 'jpeg', quality: 97 }); fs.renameSync(fp + '.tmp', fp); ok = true; }
            catch (e) {
              if (tent === 0 && /crash|closed|Target/i.test(e.message)) { console.log('aba caiu, reabrindo…'); pg = await open(); continue; }
              fail(`quadro ${f} (${(f / FPS).toFixed(2)} s): ${e.message.split('\n')[0]}`); stop = true; break;
            }
          }
          if (ok && ++done % 150 === 0) console.log(`${done}/${N} quadros  (${((Date.now() - t0) / 1000).toFixed(0)}s)`);
        }
      }));
      const missing = []; for (let f = 0; f < N; f++) if (!fs.existsSync(path.join(out, `f_${String(f).padStart(5, '0')}.jpg`))) missing.push(f);
      if (missing.length) fail(`faltam ${missing.length} quadros (primeiro: ${missing[0]}, ${(missing[0] / FPS).toFixed(2)} s). Corrija e rode de novo: ele continua de onde parou.`);
      else console.log('pronto', N);
    } else throw new Error('modo desconhecido: ' + mode);
  } catch (e) { fail(e.message.split('\n')[0]); }
  if (pageErrors.length && mode !== 'check') console.log(`AVISO: ${pageErrors.length} erro(s) no console da página (veja acima).`);
  await b.close(); srv.close(); process.exit(failed ? 1 : 0);
});

// ---------- checagem automática de todos os quadros (sem desenhar) ----------
async function check(pg) {
  const rep = await pg.evaluate(async (FPS) => {
    const R = { erros: [], avisos: [], cortes: [], legendas: {}, n: 0 };
    const dur = window.DURATION; if (!(dur > 0)) { R.erros.push('window.DURATION não definido'); return R; }
    if (!Array.isArray(window.EVENTS)) R.avisos.push('window.EVENTS não definido: sem efeitos sonoros sincronizados');
    const H = window.__HQ; if (!H) R.avisos.push('cena sem hq.js (HQ.render): checagens 3D desligadas e sem o padrão gráfico obrigatório');
    const THREE = H && H.THREE; const scene = H && H.scene, cam = H && H.cam;
    const W = innerWidth, HH = innerHeight; const N = Math.ceil(dur * FPS); R.n = N;
    const add = (map, key, f) => { (map[key] = map[key] || []).push(f); };
    const exc = {}, nan = [], noWm = [], inside = {}, near = {}, overlap = {}, oob = {}, uiZone = {}, offFocus = {};
    const vis = new Map(); const camP = [], camQ = [];
    const box = THREE && new THREE.Box3(), v = THREE && new THREE.Vector3();
    const isBig = (m) => { if (!m.geometry) return true; if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); const s = m.geometry.boundingBox.getSize(v).multiply(m.getWorldScale(new THREE.Vector3())); return Math.max(s.x, s.y, s.z) > 40 || (m.material && m.material.side === THREE.BackSide); };
    const textRect = (el) => { const r = document.createRange(); r.selectNodeContents(el); const b = r.getBoundingClientRect(); return b.width > 2 ? b : el.getBoundingClientRect(); };
    const shown = (el) => { const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden') return false; let e = el; while (e && e !== document.body) { if (+getComputedStyle(e).opacity < .05) return false; e = e.parentElement; } return (el.textContent || '').trim().length > 0; };
    for (let f = 0; f < N; f++) {
      const t = f / FPS;
      try { window.draw(t); } catch (e) { add(exc, e.message, f); continue; }
      // --- 3D
      if (scene) {
        scene.updateMatrixWorld(true); cam.updateMatrixWorld(true);
        const p = cam.position, q = cam.quaternion;
        if (![p.x, p.y, p.z, q.x, q.y, q.z, q.w].every(Number.isFinite)) nan.push(f);
        camP.push(p.clone()); camQ.push(q.clone());
        const seen = new Set();
        scene.traverseVisible(o => {
          if (!(o.isMesh || o.isSprite || o.isPoints || o.isInstancedMesh)) return;
          seen.add(o.uuid);
          if (o.isMesh && !o.isInstancedMesh && !(o.material && o.material.transparent) && !isBig(o)) {
            box.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
            if (box.containsPoint(p)) add(inside, (o.name || o.geometry.type) + ' em ' + box.getCenter(v).toArray().map(x => x.toFixed(1)).join(','), f);
          }
          if (o.isSprite) { const d = o.getWorldPosition(v).distanceTo(p); const s = o.getWorldScale(new THREE.Vector3()).x; if (d < Math.max(.4, s * .9)) add(near, 'sprite/emoji colado na câmera', f); }
          if (o.isPoints && o.geometry) { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); const bs = o.geometry.boundingSphere.clone().applyMatrix4(o.matrixWorld); if (bs.distanceToPoint(p) < 1.5) add(near, 'estrelas/Points perto da câmera (viram quadrados brancos)', f); }
        });
        for (const id of seen) { if (!vis.has(id)) vis.set(id, []); vis.get(id).push(f); }
        if (typeof window.FOCUS === 'function') {
          for (const o of (window.FOCUS(t) || [])) {
            if (!o || !o.visible) continue; box.setFromObject(o); if (box.isEmpty()) continue;
            let out = 0; const c = [];
            for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, box.max.y]) for (const z of [box.min.z, box.max.z]) { v.set(x, y, z).project(cam); c.push([v.x, v.y, v.z]); if (Math.abs(v.x) > 1.02 || Math.abs(v.y) > 1.02 || v.z > 1) out++; }
            if (out >= 3) add(offFocus, (o.name || 'objeto de foco') + ' cortado/fora do quadro', f);
          }
        }
      }
      // --- textos HTML
      const els = [...document.querySelectorAll('.o, #wm, #cap')].filter((e, i, a) => a.indexOf(e) === i);
      const on = els.filter(shown).map(e => ({ id: e.id || e.className, r: textRect(e), txt: e.textContent.trim().slice(0, 40) }));
      const wm = document.getElementById('wm'); if (!wm || !shown(wm) || !/@/.test(wm.textContent)) noWm.push(f);
      const cap = document.getElementById('cap'); if (cap && shown(cap)) R.legendas[cap.textContent.trim()] = R.legendas[cap.textContent.trim()] ?? f;
      for (const a of on) {
        if (a.r.left < -4 || a.r.right > W + 4 || a.r.top < -4 || a.r.bottom > HH + 4) add(oob, `#${a.id} sai da tela ("${a.txt}")`, f);
        if (a.id !== 'wm' && a.r.bottom > HH * .9) add(uiZone, `#${a.id} na faixa de botões/legenda do app (últimos 10%)`, f);
      }
      for (let i = 0; i < on.length; i++) for (let j = i + 1; j < on.length; j++) {
        const a = on[i].r, c = on[j].r; const w = Math.min(a.right, c.right) - Math.max(a.left, c.left), h = Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top);
        if (w > 0 && h > 0 && w * h > .08 * Math.min(a.width * a.height, c.width * c.height)) add(overlap, `#${on[i].id} × #${on[j].id}`, f);
      }
    }
    // --- análise ao longo do tempo
    const rng = (fs) => { const out = []; let a = fs[0], b = fs[0]; for (const x of fs.slice(1)) { if (x === b + 1) b = x; else { out.push([a, b]); a = b = x; } } out.push([a, b]); return out.map(([a, b]) => a === b ? `${(a / FPS).toFixed(2)}s` : `${(a / FPS).toFixed(2)}–${(b / FPS).toFixed(2)}s`).slice(0, 6).join(', ') + (out.length > 6 ? ` (+${out.length - 6})` : ''); };
    for (const [k, fs] of Object.entries(exc)) R.erros.push(`exceção em draw(): ${k} → ${rng(fs)}`);
    if (nan.length) R.erros.push(`câmera com NaN/infinito → ${rng(nan)}`);
    if (noWm.length) R.erros.push(`sem marca d'água (#wm visível com @) → ${rng(noWm)}`);
    for (const [k, fs] of Object.entries(inside)) if (fs.length >= 2) R.erros.push(`câmera DENTRO de objeto (${k}) → ${rng(fs)}`);
    for (const [k, fs] of Object.entries(offFocus)) if (fs.length >= 3) R.erros.push(`${k} → ${rng(fs)}`);
    for (const [k, fs] of Object.entries(near)) R.avisos.push(`${k} → ${rng(fs)}`);
    for (const [k, fs] of Object.entries(overlap)) if (fs.length >= 3) R.avisos.push(`textos sobrepostos ${k} → ${rng(fs)}`);
    for (const [k, fs] of Object.entries(oob)) if (fs.length >= 5) R.avisos.push(`${k} → ${rng(fs)}`);
    for (const [k, fs] of Object.entries(uiZone)) if (fs.length >= 3) R.avisos.push(`${k} → ${rng(fs)}`);
    // objetos piscando: some e volta (ou aparece e some) em 1–2 quadros
    if (scene) {
      const names = new Map(); scene.traverse(o => names.set(o.uuid, o.name || (o.isSprite ? 'sprite' : o.geometry ? o.geometry.type : o.type)));
      const blink = {};
      for (const [id, fs] of vis) { for (let i = 1; i < fs.length; i++) { const gap = fs[i] - fs[i - 1] - 1; if (gap >= 1 && gap <= 2) add(blink, names.get(id) + ' some por ' + gap + ' quadro(s)', fs[i - 1] + 1); }
        const runs = []; let s0 = fs[0]; for (let i = 1; i <= fs.length; i++) if (i === fs.length || fs[i] !== fs[i - 1] + 1) { runs.push([s0, fs[i - 1]]); s0 = fs[i]; }
        for (const [a, b] of runs) if (b - a <= 1 && a > 0 && b < N - 1) add(blink, names.get(id) + ' aparece só ' + (b - a + 1) + ' quadro(s)', a); }
      for (const [k, fs] of Object.entries(blink)) R.avisos.push(`objeto piscando: ${k} → ${rng(fs)}`);
      // câmera: cortes, trancos (mudança brusca de velocidade sem corte) e tremor
      const jerk = [], shake = [];
      for (let i = 1; i < camP.length - 1; i++) {
        const d1 = camP[i].distanceTo(camP[i - 1]), d2 = camP[i + 1].distanceTo(camP[i]);
        const a1 = camQ[i].angleTo(camQ[i - 1]) * 57.3, a2 = camQ[i + 1].angleTo(camQ[i]) * 57.3;
        const cut = d2 > .6 || a2 > 10; if (cut) { const tc = +((i + 1) / FPS).toFixed(2); const prev = R.cortes[R.cortes.length - 1];
          if (prev !== undefined && tc - (R._lastCut ?? -9) < .05) { R._whip = (R._whip || new Set()).add(prev); } else R.cortes.push(tc); R._lastCut = tc; continue; }
        if (d1 > .6 || a1 > 10) continue;
        const acc = camP[i + 1].clone().sub(camP[i]).sub(camP[i].clone().sub(camP[i - 1])).length();
        if (acc > .035 || Math.abs(a2 - a1) > .9) jerk.push(i);
        if (i > 1) { const v0 = camP[i].clone().sub(camP[i - 1]), v1 = camP[i + 1].clone().sub(camP[i]); if (v0.length() > .004 && v1.length() > .004 && v0.dot(v1) < -.5 * v0.length() * v1.length()) shake.push(i); }
      }
      if (jerk.length) R.avisos.push(`tranco de câmera (velocidade muda de uma vez, sem corte) → ${rng(jerk)}`);
      if (shake.length > 4) R.avisos.push(`câmera tremendo (vai e volta entre quadros) → ${rng(shake)}`);
      const cuts = Array.isArray(window.CUTS) ? window.CUTS : null;
      if (cuts) for (const c of R.cortes) if (!cuts.some(x => Math.abs(x - c) < .1)) R.avisos.push(`corte de câmera em ${c}s sem blur de corte (não está em window.CUTS)`);
      if (R._whip) for (const c of R._whip) R.avisos.push(`movimento de câmera rápido demais em ${c}s (vários quadros seguidos "pulando"): vira borrão/tranco; use corte seco com blur ou deixe o movimento mais lento`);
      delete R._whip; delete R._lastCut;
      let last = -99; for (const c of R.cortes) { if (c - last < .9) R.avisos.push(`dois cortes seguidos em menos de 0,9 s (${last}s e ${c}s)`); last = c; }
    }
    return R;
  }, FPS);
  // legendas: palavras que não estão no roteiro.txt (erro de grafia/transcrição)
  const rot = path.join(dir, 'roteiro.txt');
  if (fs.existsSync(rot)) {
    const norm = s => s.toLowerCase().normalize('NFC').replace(/[^\p{L}\p{N}@%$]/gu, '');
    const words = new Set(fs.readFileSync(rot, 'utf8').split(/\s+/).map(norm));
    for (const [c, f] of Object.entries(rep.legendas)) for (const w of c.split(/\s+/)) if (w && !words.has(norm(w))) rep.avisos.push(`legenda "${w}" (${(f / FPS).toFixed(2)}s) não está no roteiro.txt: confira a grafia`);
  } else rep.avisos.push('sem roteiro.txt: a grafia da legenda não pôde ser conferida');
  fs.writeFileSync(path.join(dir, 'checagem.json'), JSON.stringify(rep, null, 1));
  console.log(`\nCHECAGEM ${name}: ${rep.n} quadros varridos, ${rep.cortes.length} cortes de câmera`);
  for (const e of rep.erros) fail(e);
  for (const a of rep.avisos) console.log('AVISO', a);
  if (!rep.erros.length) console.log(rep.avisos.length ? 'OK com avisos: revise cada AVISO nos quadros de teste.' : 'OK: nenhuma falha encontrada.');
}
