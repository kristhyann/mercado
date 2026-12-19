#!/usr/bin/env node
// Gera um currículo em PDF A4 (texto selecionável) a partir de um JSON.
// Uso: node curriculos/ferramentas/gerar.mjs dados.json saida.pdf [--sem-foto] [--modelo moderno]
// Também grava uma prévia PNG de cada página ao lado do PDF (saida-p1.png ...) para revisão visual.
import { readFileSync, existsSync } from "node:fs";
import { dirname, resolve, extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const aqui = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const [arqDados, arqSaida] = args.filter((a) => !a.startsWith("--") && !isValorDeFlag(a));
function isValorDeFlag(a) { const i = args.indexOf(a); return i > 0 && args[i - 1] === "--modelo"; }
if (!arqDados || !arqSaida) { console.error("Uso: node gerar.mjs dados.json saida.pdf [--sem-foto] [--modelo moderno]"); process.exit(1); }
const semFoto = args.includes("--sem-foto");
const modelo = args.includes("--modelo") ? args[args.indexOf("--modelo") + 1] : "moderno";

const d = JSON.parse(readFileSync(arqDados, "utf8"));
const pastaModelos = join(aqui, "..", "modelos");
const css = readFileSync(join(pastaModelos, `${modelo}.css`), "utf8")
  .replace(/url\("fontes\/([^"]+)"\)/g, (_, f) => `url("data:font/ttf;base64,${readFileSync(join(pastaModelos, "fontes", f)).toString("base64")}")`);
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const tem = (x) => Array.isArray(x) ? x.length > 0 : !!x;

function fotoDataUri() {
  if (semFoto || !d.foto) return "";
  const p = resolve(dirname(arqDados), d.foto);
  if (!existsSync(p)) { console.error(`Foto não encontrada: ${p}`); process.exit(1); }
  const tipo = { ".jpg": "jpeg", ".jpeg": "jpeg", ".png": "png", ".webp": "webp" }[extname(p).toLowerCase()] || "jpeg";
  return `data:image/${tipo};base64,${readFileSync(p).toString("base64")}`;
}

const lista = (itens) => `<ul>${itens.map((i) => `<li>${esc(i)}</li>`).join("")}</ul>`;
const c = d.contato || {};
const contatos = [
  ["Localização", c.cidade], [c.whatsapp ? "Telefone / WhatsApp" : "Telefone", c.telefone], ["E-mail", c.email],
  ["LinkedIn", c.linkedin], ["Portfólio", c.portfolio],
].filter(([, v]) => v);

const foto = fotoDataUri();
const lateral = `
<aside>
  ${foto ? `<img class="foto" src="${foto}" alt="Foto de ${esc(d.nome)}">` : ""}
  <h2>Contato</h2>
  <ul>${contatos.map(([r, v]) => `<li><span class="rotulo">${esc(r)}</span>${esc(v)}</li>`).join("")}</ul>
  ${tem(d.habilidades) ? `<h2>Competências</h2><ul>${d.habilidades.map((h) => `<li>${esc(h)}</li>`).join("")}</ul>` : ""}
  ${tem(d.informatica) ? `<h2>Informática</h2><ul>${d.informatica.map((h) => `<li>${esc(h)}</li>`).join("")}</ul>` : ""}
  ${tem(d.idiomas) ? `<h2>Idiomas</h2><ul>${d.idiomas.map((h) => `<li>${esc(h)}</li>`).join("")}</ul>` : ""}
  ${tem(d.informacoes) ? `<h2>Informações</h2><ul>${d.informacoes.map((h) => `<li>${esc(h)}</li>`).join("")}</ul>` : ""}
</aside>`;

const item = (titulo, sub, periodo, corpo = "") => `
<div class="item">
  <div class="item-topo"><span class="item-titulo">${esc(titulo)}</span>${periodo ? `<span class="item-periodo">${esc(periodo)}</span>` : ""}</div>
  ${sub ? `<div class="item-sub">${esc(sub)}</div>` : ""}${corpo}
</div>`;

const principal = `
<main>
  <h1>${esc(d.nome)}</h1>
  ${d.cargo ? `<div class="cargo">${esc(d.cargo)}</div>` : ""}
  ${d.resumo ? `<h2>Resumo profissional</h2><p>${esc(d.resumo)}</p>` : ""}
  ${d.objetivo ? `<h2>Objetivo</h2><p>${esc(d.objetivo)}</p>` : ""}
  ${tem(d.experiencias) ? `<h2>Experiência profissional</h2>${d.experiencias.map((e) =>
      item(e.cargo, e.empresa, e.periodo, tem(e.atividades) ? lista(e.atividades) : "")).join("")}` : ""}
  ${tem(d.projetos) ? `<h2>Projetos e atividades</h2>${d.projetos.map((e) =>
      item(e.nome, e.contexto, e.periodo, tem(e.atividades) ? lista(e.atividades) : "")).join("")}` : ""}
  ${tem(d.formacao) ? `<h2>Formação acadêmica</h2>${d.formacao.map((f) => item(f.curso, f.instituicao, f.periodo)).join("")}` : ""}
  ${tem(d.cursos) ? `<h2>Cursos e certificações</h2>${d.cursos.map((f) => item(f.nome, f.instituicao, f.periodo)).join("")}` : ""}
</main>`;

const html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8">
<title>Currículo - ${esc(d.nome)}</title><style>${css}</style></head>
<body><div class="pagina">${lateral}${principal}</div></body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent(html, { waitUntil: "load" });
await page.evaluate(() => document.fonts.ready);
await page.pdf({ path: arqSaida, format: "A4", printBackground: true, preferCSSPageSize: true });
// Prévia PNG (para revisão visual de alinhamento, cortes e foto)
await page.setViewportSize({ width: 794, height: 1123 });
const base = arqSaida.replace(/\.pdf$/i, "");
await page.screenshot({ path: `${base}-previa.png`, fullPage: true });
await browser.close();
console.log(`PDF gerado: ${arqSaida}\nPrévia: ${base}-previa.png`);
