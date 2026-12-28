import { expect, goTo, openApp, test } from './helpers';

test.use({ permissions: ['notifications'] });

test('apagar a data programada não mostra "Invalid Date" no início', async ({ page }) => {
  await openApp(page, 'notificacoes');
  await page.getByRole('switch', { name: 'Programar horário de início' }).click();
  await page.getByLabel('Data e horário').fill('');
  await page.waitForTimeout(800); // passa pelo salvamento automático
  await goTo(page, 'Início');
  await expect(page.getByRole('button', { name: 'Programar início' })).toBeDisabled();
  await expect(page.getByText('Informe data e horário.')).toBeVisible();
  await expect(page.getByText('Invalid Date')).toHaveCount(0);
});

test('reutilizar um registro mostra no início a plataforma que será usada', async ({ page }) => {
  await openApp(page);
  await page.getByRole('button', { name: 'Testar notificação' }).click();
  await expect(page.getByTestId('toast')).toBeVisible();
  await goTo(page, 'Plataformas');
  await page.getByRole('button', { name: 'Nova', exact: true }).click();
  await page.getByLabel('Nome').fill('Loja Azul');
  await page.getByRole('button', { name: 'Salvar' }).click();
  await page.getByRole('button', { name: 'Usar Loja Azul como padrão' }).click();
  await goTo(page, 'Histórico');
  await page.getByTestId('record').locator('summary').click();
  await page.getByRole('button', { name: 'Reutilizar configuração' }).click();
  await goTo(page, 'Início');
  await expect(page.getByTestId('preview-title')).toHaveText('Minha Plataforma');
  await expect(page.getByRole('button', { name: 'Trocar plataforma' })).toContainText('Minha Plataforma');
});

test('painel fechado pelo sistema (botão Voltar do Android) pode ser aberto de novo', async ({ page }) => {
  await openApp(page, 'plataformas');
  const edit = page.getByRole('button', { name: 'Editar Minha Plataforma' });
  await edit.click();
  await expect(page.getByRole('dialog')).toBeVisible();
  // Num segundo Voltar o Chrome ignora o preventDefault e fecha o <dialog> por conta própria.
  await page.evaluate(() => document.querySelector('dialog')?.close());
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await edit.click();
  await expect(page.getByRole('dialog')).toBeVisible();
});

test('não oferece atualizar o app no meio de uma execução', async ({ page }) => {
  await openApp(page);
  // Faz o navegador informar uma versão nova à espera.
  await page.addInitScript(() => {
    Object.defineProperty(ServiceWorkerRegistration.prototype, 'waiting', {
      get: () => ({ state: 'installed', postMessage() {} }),
    });
  });
  await page.reload();
  await page.getByRole('button', { name: 'Iniciar' }).click();
  await expect(page.getByTestId('run-status')).toHaveText('Em execução');
  await goTo(page, 'Configurações');
  await expect(page.getByRole('button', { name: 'Atualizar agora' })).toBeDisabled();
});

test('abre mesmo com o banco ocupado por outra aba', async ({ page, context }) => {
  await openApp(page);
  // Uma leitura que nunca termina, como a de uma aba congelada pelo Android.
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        const request = indexedDB.open('ht-notify');
        request.onsuccess = () => {
          const store = request.result.transaction(['platforms', 'kv', 'runs']).objectStore('kv');
          const loop = () => {
            store.get('x').onsuccess = loop;
          };
          loop();
          resolve();
        };
      }),
  );
  const second = await context.newPage();
  await second.goto('/');
  await expect(second.getByRole('navigation')).toBeVisible({ timeout: 6_000 });
});

test('se o app não carregar, explica e permite tentar de novo', async ({ browser }) => {
  const context = await browser.newContext({ serviceWorkers: 'block' });
  const page = await context.newPage();
  await page.route('**/assets/main-*.js', (route) => route.abort());
  await page.goto('/');
  await expect(page.getByText('Abrindo o HT Notify')).toBeVisible();
  const retry = page.getByRole('button', { name: 'Tentar de novo' });
  await expect(retry).toBeVisible({ timeout: 10_000 });
  await page.unroute('**/assets/main-*.js');
  await retry.click();
  await expect(page.getByRole('navigation')).toBeVisible();
  await context.close();
});
