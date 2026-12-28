import { readFile } from 'node:fs/promises';
import { expect, goTo, openApp, systemNotifications, test } from './helpers';

test.use({ permissions: ['notifications'] });

const picture = (page: import('@playwright/test').Page, type: string) =>
  page.evaluate((mime) => {
    const canvas = document.createElement('canvas');
    canvas.width = 900;
    canvas.height = 500;
    const context = canvas.getContext('2d')!;
    for (let i = 0; i < 90; i++) {
      context.fillStyle = `hsl(${i * 4} 80% 50%)`;
      context.fillRect(i * 10, 0, 10, 500);
    }
    return canvas.toDataURL(mime).split(',')[1]!;
  }, type);

test('plataforma: criar com ícone, usar na notificação, editar, duplicar e excluir', async ({ page }) => {
  await openApp(page, 'plataformas');
  await page.getByRole('button', { name: 'Nova' }).click();
  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByText('Dê um nome à plataforma.')).toBeVisible();
  await page.getByLabel('Nome').fill('Curso Aurora');

  const input = page.getByTestId('icon-file');
  await input.setInputFiles({ name: 'falso.png', mimeType: 'image/png', buffer: Buffer.from('<svg onload=alert(1)>') });
  await expect(page.getByText('Formato não aceito')).toBeVisible();
  for (const type of ['image/png', 'image/jpeg', 'image/webp']) {
    const buffer = Buffer.from(await picture(page, type), 'base64');
    await input.setInputFiles({ name: 'foto', mimeType: type, buffer });
    await page.getByLabel('Zoom').fill('2');
    await page.getByRole('button', { name: 'Usar imagem' }).click();
    await expect(page.getByRole('button', { name: 'Trocar ícone' })).toBeVisible();
  }
  await page.getByLabel('Valor padrão').fill('4790');
  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByTestId('platform')).toHaveCount(2);

  await page.getByRole('button', { name: 'Usar Curso Aurora como padrão' }).click();
  await goTo(page, 'Início');
  await page.getByRole('button', { name: 'Testar notificação' }).click();
  await expect(page.getByTestId('toast').filter({ hasText: 'Teste aceito' })).toBeVisible();
  const [shown] = await systemNotifications(page);
  expect(shown?.title).toBe('Curso Aurora');
  expect(shown?.body).toContain('R$ 47,90');
  expect(shown?.icon).toMatch(/^data:image\/webp;base64,/);

  await page.reload();
  await goTo(page, 'Plataformas');
  await page.getByRole('button', { name: 'Editar Curso Aurora' }).click();
  await page.getByRole('button', { name: 'Remover' }).click();
  await page.getByLabel('Nome').fill('Curso Boreal');
  await page.getByRole('button', { name: 'Salvar' }).click();
  await page.getByRole('button', { name: 'Duplicar Curso Boreal' }).click();
  await expect(page.getByTestId('platform')).toHaveCount(3);
  await page.getByRole('button', { name: 'Excluir Curso Boreal', exact: true }).click();
  await page.getByRole('button', { name: 'Excluir', exact: true }).click();
  await expect(page.getByTestId('platform')).toHaveCount(2);
  await expect(page.getByText('Curso Boreal (cópia)')).toBeVisible();
});

test('backup: exportar, redefinir, recusar arquivo ruim e importar', async ({ page }) => {
  await openApp(page, 'plataformas');
  await page.getByRole('button', { name: 'Editar Minha Plataforma' }).click();
  await page.getByLabel('Nome').fill('Guardada');
  await page.getByRole('button', { name: 'Salvar' }).click();
  await goTo(page, 'Configurações');
  await page.getByText('Escuro', { exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exportar backup' }).click();
  const text = await readFile(await (await download).path(), 'utf8');
  expect(text).toContain('Não representam vendas');

  await page.getByRole('button', { name: 'Redefinir configurações' }).click();
  await page.getByRole('button', { name: 'Redefinir', exact: true }).click();
  await expect(page.getByLabel('Plataforma padrão')).toHaveText('Minha Plataforma');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

  const input = page.getByTestId('backup-file');
  await input.setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{oops') });
  await expect(page.getByText('não é um JSON válido')).toBeVisible();
  await input.setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(text) });
  await page.getByRole('button', { name: 'Substituir' }).click();
  await expect(page.getByLabel('Plataforma padrão')).toHaveText('Guardada');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});

test('histórico: pesquisar, filtrar, exportar, excluir e limpar', async ({ page }) => {
  await openApp(page);
  for (let i = 0; i < 2; i++) {
    await page.getByRole('button', { name: 'Testar notificação' }).click();
    await expect.poll(async () => (await systemNotifications(page)).length).toBe(i + 1);
    await page.waitForTimeout(1_600);
  }
  await goTo(page, 'Histórico');
  const count = page.getByTestId('history-count');
  await expect(count).toHaveText('2 registros');
  await page.getByRole('button', { name: 'Filtros', exact: true }).click();
  await page.getByLabel('Tipo').selectOption('commission');
  await expect(count).toHaveText('0 registros');
  await page.getByRole('button', { name: 'Limpar filtros' }).click();
  await page.getByLabel('Pesquisar no histórico').fill('PLATAFORMA');
  await expect(count).toHaveText('2 registros');
  await page.getByLabel('De', { exact: true }).fill('2099-01-01');
  await expect(count).toHaveText('0 registros');
  await page.getByRole('button', { name: 'Limpar filtros' }).click();

  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exportar CSV' }).click();
  expect(await readFile(await (await download).path(), 'utf8')).toContain('SIMULADO');

  await page.getByTestId('record').first().locator('summary').click();
  await page.getByRole('button', { name: 'Excluir', exact: true }).click();
  await expect(count).toHaveText('1 registro');
  await page.getByRole('button', { name: 'Limpar histórico' }).click();
  await page.getByRole('button', { name: 'Excluir', exact: true }).last().click();
  await expect(page.getByText('Nenhum disparo registrado')).toBeVisible();
});

test('armazenamento cheio: avisa acima do painel e não perde a edição (erro simulado)', async ({ page }) => {
  await openApp(page, 'plataformas');
  await page.getByRole('button', { name: 'Editar Minha Plataforma' }).click();
  await page.getByLabel('Nome').fill('Sem espaço');
  await page.evaluate(() => {
    IDBObjectStore.prototype.put = () => {
      throw new DOMException('cheio', 'QuotaExceededError');
    };
  });
  await page.getByRole('button', { name: 'Salvar' }).click();
  await expect(page.getByText('armazenamento do aparelho está cheio')).toBeVisible();
  await expect(page.locator('.toasts:popover-open')).toHaveCount(1);
  await expect(page.getByLabel('Nome')).toHaveValue('Sem espaço');
});

test('importar um backup atualiza o intervalo sugerido na tela', async ({ page }) => {
  await openApp(page, 'configuracoes');
  const field = page.getByLabel('Tempo entre notificações').first();
  await field.fill('45');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exportar backup' }).click();
  const buffer = await readFile(await (await download).path());
  await page.getByRole('button', { name: 'Redefinir configurações' }).click();
  await page.getByRole('button', { name: 'Redefinir', exact: true }).click();
  await expect(field).toHaveValue('30');
  await page.getByTestId('backup-file').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer });
  await page.getByRole('button', { name: 'Substituir' }).click();
  await expect(field).toHaveValue('45');
});
