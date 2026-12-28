import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join } from 'node:path';
import { expect, goTo, openApp, status, systemNotifications, test } from './helpers';

test.describe('com permissão', () => {
  test.use({ permissions: ['notifications'] });

  test('funciona offline depois do primeiro acesso, inclusive os disparos', async ({ page, context }) => {
    await openApp(page);
    // Direto do primeiro acesso: as telas ainda não carregadas têm de vir do cache.
    await context.setOffline(true);
    await page.reload();
    for (const name of ['Plataformas', 'Notificações', 'Histórico', 'Configurações', 'Início']) {
      await goTo(page, name);
      await expect(page.getByRole('main')).toBeVisible();
    }
    await page.getByRole('button', { name: 'Testar notificação' }).click();
    await expect(page.getByTestId('toast')).toContainText('Teste aceito');
    expect((await systemNotifications(page))[0]?.icon).toMatch(/^data:image\/png/);
  });

  test('horário programado inicia sozinho', async ({ page }) => {
    await openApp(page, 'notificacoes');
    await page.getByLabel('Notificações individuais').fill('1');
    await page.getByRole('switch', { name: 'Programar horário de início' }).click();
    await page.clock.install();
    await page.getByRole('button', { name: 'Programar início' }).click();
    await expect(status(page)).toHaveText('Aguardando');
    await page.clock.runFor(61_000);
    await expect(status(page)).toHaveText('Aguardando');
    for (let i = 0; i < 12; i++) {
      await page.clock.runFor(30_000);
      await page.waitForTimeout(50);
    }
    await expect(status(page)).toHaveText('Concluído');
  });
});

test('permissão negada: avisa e não inventa disparos', async ({ page }) => {
  // Sem concessão, o Chromium automatizado responde "denied".
  await openApp(page);
  await page.getByRole('button', { name: 'Iniciar' }).click();
  await expect(page.getByTestId('toast')).toContainText('bloqueadas');
  await expect(page.getByRole('button', { name: 'Iniciar' })).toBeEnabled();
  await expect(page.getByTestId('run-progress')).toHaveCount(0);
  await goTo(page, 'Histórico');
  await expect(page.getByText('Nenhum disparo registrado')).toBeVisible();
});

test('navegador sem suporte: o app abre e explica (API removida por mock)', async ({ page }) => {
  await page.addInitScript(() => {
    Reflect.deleteProperty(window, 'Notification');
  });
  await openApp(page);
  await expect(page.getByText('Este navegador não oferece notificações.')).toBeVisible();
  await page.getByRole('button', { name: 'Testar notificação' }).click();
  await expect(page.getByTestId('toast')).toContainText('não oferece');
});

test('instalação: usa o evento do navegador e, sem ele, mostra instruções (evento simulado)', async ({ page }) => {
  await openApp(page, 'configuracoes');
  const button = page.getByRole('button', { name: 'Instalar aplicativo' });
  await page.evaluate(() => {
    const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt: () => {
        document.body.dataset['prompted'] = '1';
        return Promise.resolve();
      },
      userChoice: Promise.resolve({ outcome: 'dismissed' }),
    });
    window.dispatchEvent(event);
  });
  await button.click();
  await expect(page.locator('body')).toHaveAttribute('data-prompted', '1');
  await button.click();
  await expect(page.getByRole('dialog')).toContainText('Instalar aplicativo');
  await page.getByRole('button', { name: 'Fechar' }).click();
  await page.evaluate(() => window.dispatchEvent(new Event('appinstalled')));
  await expect(button).toHaveCount(0);
});

test('o Chromium considera o app instalável', async ({ page, context }) => {
  await openApp(page);
  const session = await context.newCDPSession(page);
  const { errors } = await session.send('Page.getAppManifest');
  expect(errors).toEqual([]);
  const { installabilityErrors } = await session.send('Page.getInstallabilityErrors');
  expect(installabilityErrors.filter((error) => error.errorId !== 'in-incognito')).toEqual([]);
});

test('nova versão espera o usuário e troca ao confirmar', async ({ page }) => {
  // Servidor próprio, para publicar um sw.js novo sem afetar os outros testes.
  let version = 1;
  const types: Record<string, string> = {
    '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.svg': 'image/svg+xml',
  };
  const server = createServer((request, response) => {
    const path = request.url === '/' ? '/index.html' : (request.url ?? '');
    readFile(join('dist', path)).then(
      (content) => {
        response.setHeader('Content-Type', types[extname(path)] ?? 'application/octet-stream');
        response.end(path === '/sw.js' ? `${content.toString()}\n// v${version}` : content);
      },
      () => response.writeHead(404).end(),
    );
  });
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const { port } = server.address() as AddressInfo;
  const notice = page.getByText('Há uma nova versão do app.');

  await page.goto(`http://localhost:${port}/`);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await expect(notice).toHaveCount(0);
  version = 2;
  await page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.update());
  await expect(notice).toBeVisible();
  await Promise.all([page.waitForEvent('load'), page.getByRole('button', { name: 'Atualizar' }).click()]);
  await expect(page.getByRole('navigation')).toBeVisible();
  await expect(notice).toHaveCount(0);
  server.close();
});

test('dados locais inacessíveis mostram uma saída', async ({ page, problems }) => {
  await page.addInitScript(() => {
    IDBFactory.prototype.open = () => {
      throw new DOMException('bloqueado', 'UnknownError');
    };
  });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Não foi possível abrir os dados locais' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tentar de novo' })).toBeVisible();
  expect(problems.splice(0).join()).toContain('Falha ao iniciar');
});
