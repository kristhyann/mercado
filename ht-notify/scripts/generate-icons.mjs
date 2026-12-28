// Gera os ícones PNG a partir do símbolo original (três disparos em sequência e o sinal no último).
import { writeFile, mkdir } from 'node:fs/promises';
import { chromium } from '@playwright/test';

const OUT = new URL('../public/icons/', import.meta.url);
const INK = '#12181f';
const SIGNAL = '#ffc233';

const mark = (color) => `
  <g fill="${color}">
    <rect x="120" y="262" width="68" height="130" rx="34"/>
    <rect x="222" y="196" width="68" height="196" rx="34"/>
    <rect x="324" y="248" width="68" height="144" rx="34"/>
    <circle cx="358" cy="158" r="46"/>
  </g>`;
const svg = (body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${body}</svg>`;

const icon = svg(`<rect width="512" height="512" rx="116" fill="${INK}"/>${mark(SIGNAL)}`);
const full = svg(
  `<rect width="512" height="512" fill="${INK}"/><g transform="translate(256 256) scale(.78) translate(-256 -252)">${mark(SIGNAL)}</g>`,
);
// O Android usa só o canal alfa do badge.
const badge = svg(`<g transform="translate(256 256) scale(1.45) translate(-256 -252)">${mark('#fff')}</g>`);

const files = [
  ['icon-192.png', icon, 192],
  ['icon-512.png', icon, 512],
  ['maskable-512.png', full, 512],
  ['apple-touch-icon.png', full, 180],
  ['badge-96.png', badge, 96],
];

await mkdir(OUT, { recursive: true });
await writeFile(new URL('icon.svg', OUT), icon);
const browser = await chromium.launch();
for (const [name, source, size] of files) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<style>*{margin:0}svg{display:block;width:100vw;height:100vh}</style>${source}`);
  await writeFile(new URL(name, OUT), await page.screenshot({ omitBackground: true }));
  await page.close();
}
await browser.close();
