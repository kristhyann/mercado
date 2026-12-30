/** Teste de navegação ponta a ponta: navegador real (Playwright) + `next start` + emuladores do Firebase
 *  + API do Mercado Pago simulada. Rodar com: npm run test:e2e */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { spawn, type ChildProcess } from 'node:child_process';
import { createHmac, randomUUID } from 'node:crypto';
import { chromium, type Browser, type Page } from 'playwright';
import { startMpMock } from './mp-mock';

const PORT = 3100;
const BASE = `http://localhost:${PORT}`;
const SECRET = 'segredo-do-webhook-de-teste-123';
const TOKEN = 'TEST-1111111111-token-valido';

describe('navegação completa', () => {
  let mock: Awaited<ReturnType<typeof startMpMock>>;
  let server: ChildProcess;
  let browser: Browser;
  const errors: string[] = [];

  beforeAll(async () => {
    mock = await startMpMock();
    const env = { ...process.env, PORT: String(PORT), APP_URL: BASE, MP_API_BASE: mock.url, CRON_SECRET: 'cron-e2e', NODE_ENV: 'production' as const };
    server = spawn('node_modules/.bin/next', ['start', '-p', String(PORT)], { env, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
    server.stderr!.on('data', (d) => process.stderr.write(`[next] ${d}`));
    try { await fetch(BASE); throw new Error(`porta ${PORT} já está em uso por outro processo`); } catch (e) { if ((e as Error).message.startsWith('porta')) throw e; }
    for (let i = 0; i < 120; i++) { try { if ((await fetch(BASE)).status < 500) break; } catch { /* subindo */ } await new Promise((r) => setTimeout(r, 500)); }
    // dados iniciais: credenciais de teste, produto à venda, administrador
    process.env.MP_API_BASE = mock.url;
    const { db, adminAuth } = await import('@/lib/firebase-admin');
    for (const c of ['orders', 'ratelimits', 'settings', 'audit']) { const s = await db().collection(c).get(); await Promise.all(s.docs.map((d) => d.ref.delete())); }
    const u = await adminAuth().createUser({ email: 'admin@olhaso3d.teste', password: 'Senha-Forte-123!' }).catch(() => adminAuth().getUserByEmail('admin@olhaso3d.teste'));
    await adminAuth().setCustomUserClaims(u.uid, { admin: true });
    await adminAuth().createUser({ email: 'comum@olhaso3d.teste', password: 'Senha-Forte-123!' }).catch(() => null);
    browser = await chromium.launch();
  });
  afterAll(async () => { await browser?.close(); if (server?.pid) { try { process.kill(-server.pid, 'SIGTERM'); } catch { /* já encerrado */ } } await mock?.close(); });

  const page = async (w = 390, h = 844) => {
    const p = await browser.newPage({ viewport: { width: w, height: h } });
    p.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
    p.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(`console: ${m.text()}`); });
    return p;
  };
  const noOverflow = async (p: Page) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

  it('painel: proteção, login e configuração pelo painel (Mercado Pago + produto)', async () => {
    expect((await fetch(`${BASE}/api/admin/stats`)).status).toBe(401);
    expect((await fetch(`${BASE}/api/admin/product`, { method: 'PUT', headers: { origin: BASE, 'content-type': 'application/json' }, body: '{}' })).status).toBe(401);
    expect((await fetch(`${BASE}/api/admin/product`, { method: 'PUT', headers: { origin: 'https://malicioso.com' }, body: '{}' })).status).toBe(403);
    // antes da configuração, a página mostra vendas pausadas e o checkout não abre
    const v = await page(); await v.goto(BASE); expect(await v.getByText('Vendas pausadas').count()).toBeGreaterThan(0); await v.close();
    const p = await page(1280, 900);
    await p.goto(`${BASE}/admin`); await p.waitForURL('**/admin/login');
    await p.getByLabel('E-mail').fill('comum@olhaso3d.teste'); await p.getByLabel('Senha').fill('Senha-Forte-123!');
    await p.getByRole('button', { name: 'Entrar' }).click(); await p.getByText('não tem permissão').waitFor();
    await p.getByLabel('E-mail').fill('admin@olhaso3d.teste'); await p.getByLabel('Senha').fill('senha-errada');
    await p.getByRole('button', { name: 'Entrar' }).click(); await p.getByText('E-mail ou senha incorretos.').waitFor();
    await p.getByLabel('Senha').fill('Senha-Forte-123!'); await p.getByRole('button', { name: 'Entrar' }).click();
    await p.waitForURL(`${BASE}/admin`);
    const cookie = (await p.context().cookies()).find((c) => c.name === '__session')!;
    expect(cookie.httpOnly).toBe(true); expect(cookie.sameSite).toBe('Strict');
    // abrir vendas sem Mercado Pago é recusado
    await p.getByRole('link', { name: 'Produto' }).click();
    await p.getByLabel('Link de entrega', { exact: false }).fill('https://example.com/entrega-do-pack');
    await p.getByText('Vendas pausadas').click();
    p.once('dialog', (d) => d.accept());
    await p.getByRole('button', { name: 'Salvar alterações' }).click(); await p.getByText('Configure o Mercado Pago antes de abrir as vendas.').waitFor();
    // Mercado Pago pelo painel
    await p.getByRole('link', { name: 'Mercado Pago' }).click();
    await p.getByLabel('Public Key').fill('TEST-public-key-1234567890');
    await p.getByLabel('Access Token', { exact: false }).fill(TOKEN);
    await p.getByLabel('Assinatura secreta do webhook', { exact: false }).fill(SECRET);
    await p.getByRole('button', { name: 'Salvar' }).click(); await p.getByText('Salvo. Credenciais guardadas criptografadas.').waitFor();
    expect(await p.content()).not.toContain(TOKEN); expect(await p.content()).not.toContain(SECRET);
    await p.getByRole('button', { name: 'Testar conexão' }).click(); await p.getByText('Conectado à conta VENDEDOR_TESTE', { exact: false }).first().waitFor();
    await p.getByText(`${BASE}/api/webhooks/mercadopago`).waitFor();
    // produto: validação de preço e abertura das vendas
    await p.getByRole('link', { name: 'Produto' }).click();
    await p.getByLabel('Link de entrega', { exact: false }).fill('https://example.com/entrega-do-pack');
    await p.getByLabel('Preço (R$)').fill('0,50');
    await p.getByRole('button', { name: 'Salvar alterações' }).click(); await p.getByText('Mínimo R$ 1,00').waitFor();
    await p.getByLabel('Preço (R$)').fill('27,90');
    await p.getByText('Vendas pausadas').click();
    p.once('dialog', (d) => d.accept());
    await p.getByRole('button', { name: 'Salvar alterações' }).click(); await p.getByText('✅ Produto salvo.').waitFor();
    await p.getByRole('link', { name: 'Auditoria' }).click(); await p.getByText('Alterou o produto').first().waitFor();
    expect(await p.content()).not.toContain(TOKEN);
    await p.close();
  });

  it('página de vendas: conteúdo, vídeos, responsividade e links', async () => {
    for (const [w, h] of [[360, 780], [768, 1024], [1366, 860]]) {
      const p = await page(w, h);
      const r = await p.goto(BASE, { waitUntil: 'networkidle' });
      expect(r!.status()).toBe(200);
      expect(r!.headers()['content-security-policy']).toContain("frame-ancestors 'none'");
      await expect(p.getByRole('heading', { level: 1 }).textContent()).resolves.toContain('sem precisar criar');
      expect(await p.getByText('QUERO MEU PACK 3D AGORA').count()).toBe(1);
      expect(await p.locator('#videos figure').count()).toBe(10);
      expect(await p.locator('#resultados img').count()).toBe(2);
      expect(await p.getByText('Não são promessa nem garantia', { exact: false }).count()).toBe(1);
      expect(await noOverflow(p)).toBe(true);
      await p.close();
    }
    // vídeo do carrossel toca quando visível, começa mudo e o som pode ser ligado
    const p = await page();
    await p.goto(BASE, { waitUntil: 'networkidle' });
    await p.locator('#videos').scrollIntoViewIfNeeded();
    await p.waitForTimeout(1500);
    const playing = await p.locator('#videos video').evaluateAll((vs) => (vs as HTMLVideoElement[]).filter((v) => !v.paused).map((v) => v.muted));
    expect(playing.length).toBeGreaterThanOrEqual(1); expect(playing.every((m) => m)).toBe(true);
    await p.locator('#videos button[aria-pressed]').first().click();
    // vídeos fora da tela ficam pausados
    await p.locator('#faq').scrollIntoViewIfNeeded(); await p.waitForTimeout(800);
    expect(await p.locator('#videos video').evaluateAll((vs) => (vs as HTMLVideoElement[]).every((v) => v.paused))).toBe(true);
    // botão fixo no celular aparece após rolar e some na oferta
    await p.evaluate(() => window.scrollTo(0, 1400)); await p.waitForTimeout(700);
    const sticky = p.locator('div.fixed.bottom-0');
    expect(await sticky.getAttribute('aria-hidden')).toBe('false');
    await p.locator('#oferta').scrollIntoViewIfNeeded(); await p.waitForTimeout(800);
    expect(await sticky.getAttribute('aria-hidden')).toBe('true');
    // FAQ abre
    await p.getByText('É assinatura ou mensalidade?').click();
    await expect(p.getByText('pagamento único de R$', { exact: false }).isVisible()).resolves.toBe(true);
    for (const path of ['/termos', '/privacidade', '/robots.txt', '/sitemap.xml', '/img/og.jpg', '/previews/cidade-meta.mp4', '/icon.png']) expect((await fetch(BASE + path)).status, path).toBe(200);
    expect((await fetch(`${BASE}/rota-que-nao-existe`)).status).toBe(404);
    await p.close();
  });

  it('compra com Pix: checkout → QR Code → webhook → acesso liberado', async () => {
    const p = await page();
    await p.goto(BASE, { waitUntil: 'networkidle' });
    await p.getByText('QUERO MEU PACK 3D AGORA').click();
    await p.waitForURL('**/checkout');
    const cont = p.getByRole('button', { name: 'Continuar para o pagamento' });
    await p.getByLabel('Nome completo').fill('Maria Compradora');
    await p.getByLabel('E-mail', { exact: false }).fill('maria@compradora.teste');
    expect(await cont.isDisabled()).toBe(true); // termos ainda não aceitos
    await p.getByRole('checkbox').check();
    await cont.click();
    await p.getByRole('button', { name: /Gerar Pix de R\$\s?27,90/ }).click();
    await p.waitForURL(/\/pedido\/[a-f0-9]{32}$/);
    await p.getByText('Pague com Pix').waitFor();
    expect(p.url()).not.toContain('#t='); // token removido da barra de endereço
    expect(await p.getByAltText('QR Code do Pix').count()).toBe(1);
    const code = await p.locator('#pix-code').inputValue();
    expect(code).toMatch(/^0002/);
    await p.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: BASE });
    await p.getByRole('button', { name: 'Copiar código Pix' }).click();
    await p.getByText('✔ Código copiado!').waitFor();
    // o comprador pagou: o Mercado Pago aprova e envia o webhook assinado
    const id = p.url().split('/').pop()!;
    const pay = [...mock.payments.values()].find((x) => x.external_reference === id)!;
    expect(pay.transaction_amount).toBe(27.9);
    mock.set(pay.id, { status: 'approved', status_detail: 'accredited' });
    const ts = String(Math.floor(Date.now() / 1000)); const req = randomUUID();
    const v1 = createHmac('sha256', SECRET).update(`id:${pay.id};request-id:${req};ts:${ts};`).digest('hex');
    const wh = await fetch(`${BASE}/api/webhooks/mercadopago?data.id=${pay.id}&type=payment`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-signature': `ts=${ts},v1=${v1}`, 'x-request-id': req }, body: JSON.stringify({ type: 'payment', data: { id: String(pay.id) } }) });
    expect(wh.status).toBe(200);
    await p.getByText('Pagamento aprovado!').waitFor({ timeout: 15000 });
    await p.route('https://example.com/**', (r) => r.fulfill({ status: 200, body: 'arquivo do pack' }));
    await p.getByRole('button', { name: 'ACESSAR MEU PACK' }).click();
    await p.waitForURL('https://example.com/entrega-do-pack');
    // reabrir o pedido no mesmo navegador continua funcionando (token salvo localmente)
    await p.goto(`${BASE}/pedido/${id}`); await p.getByText('Pagamento aprovado!').waitFor();
    // em outro navegador, sem o token, o pedido não aparece
    const other = await browser.newPage(); await other.goto(`${BASE}/pedido/${id}`); await other.getByText('Pedido não encontrado').waitFor(); await other.close();
    await p.close();
  });

  it('painel: dashboard, compras, filtros, CSV e saída', async () => {
    const p = await page(1280, 900);
    await p.goto(`${BASE}/admin/login`);
    await p.getByLabel('E-mail').fill('admin@olhaso3d.teste'); await p.getByLabel('Senha').fill('Senha-Forte-123!');
    await p.getByRole('button', { name: 'Entrar' }).click(); await p.waitForURL(`${BASE}/admin`);
    await p.getByText('Compras aprovadas').waitFor();
    await expect(p.getByText('Faturamento bruto', { exact: true }).locator('xpath=..').textContent()).resolves.toContain('27,90');
    await p.getByRole('link', { name: 'Compras' }).click();
    await p.getByText('maria@compradora.teste').first().waitFor();
    await p.getByPlaceholder('Buscar por e-mail exato').fill('ninguem@x.com'); await p.getByRole('button', { name: 'Filtrar' }).click();
    await p.getByText('Nenhuma compra encontrada.').waitFor();
    await p.getByPlaceholder('Buscar por e-mail exato').fill('maria@compradora.teste'); await p.locator('select').selectOption('approved'); await p.getByRole('button', { name: 'Filtrar' }).click();
    await p.locator('td', { hasText: 'Aprovado' }).first().waitFor();
    const csv = await p.evaluate(async () => (await fetch('/api/admin/orders?format=csv')).text());
    expect(csv).toContain('maria@compradora.teste'); expect(csv).toContain('27,90');
    await p.getByRole('button', { name: 'Sair' }).click(); await p.waitForURL('**/admin/login');
    expect((await p.evaluate(async () => (await fetch('/api/admin/stats')).status))).toBe(401);
    await p.close();
  });

  it('sem erros de JavaScript no navegador', () => { expect(errors).toEqual([]); });
});
