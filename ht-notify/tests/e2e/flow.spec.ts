import { expect, goTo, openApp, status, systemNotifications, test } from './helpers';

test.use({ permissions: ['notifications'] });

async function program(page: import('@playwright/test').Page, quantity: number, seconds = 5) {
  await goTo(page, 'Notificações');
  await page.getByLabel('Notificações individuais').fill(String(quantity));
  await page.getByLabel('Tempo entre notificações').first().fill(String(seconds));
}

test('execução completa emite notificações reais, distintas e identificadas', async ({ page }) => {
  await openApp(page);
  await program(page, 3);
  await expect(page.getByTestId('summary')).toContainText('R$ 59,70');
  await page.getByRole('button', { name: 'Iniciar agora' }).click();
  await expect(status(page)).toHaveText('Em execução');
  await expect(status(page)).toHaveText('Concluído', { timeout: 20_000 });
  await expect(page.getByTestId('run-progress')).toHaveText('3 de 3 disparos');
  await expect(page.getByTestId('run-value')).toHaveText('R$ 59,70');

  const shown = await systemNotifications(page);
  expect(shown).toHaveLength(3);
  expect(new Set(shown.map((item) => item.tag)).size).toBe(3);
  for (const item of shown) {
    expect(item.title).toBe('Minha Plataforma');
    expect(item.body).toMatch(/^Pix aprovado! Venda: R\$ 19,90 \| Pedido: DEMO\d{4}\w{7}\nNotificação de demonstração\.$/);
  }

  await goTo(page, 'Histórico');
  await expect(page.getByTestId('history-count')).toHaveText('3 registros');
  await page.getByTestId('record').first().locator('summary').click();
  await expect(page.getByTestId('record').first().getByText('Aceito pela API')).toBeVisible();
  await page.getByRole('button', { name: 'Reutilizar configuração' }).click();
  await expect(page.getByLabel('Notificações individuais')).toHaveValue('3');
});

test('pausar, continuar e cancelar', async ({ page }) => {
  await openApp(page);
  await program(page, 5, 60);
  await page.getByRole('button', { name: 'Iniciar agora' }).click();
  await expect(page.getByTestId('run-progress')).toHaveText('1 de 5 disparos');
  await page.getByRole('button', { name: 'Pausar' }).click();
  await expect(status(page)).toHaveText('Pausado');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(status(page)).toHaveText('Em execução');
  await page.getByRole('button', { name: 'Cancelar', exact: true }).click();
  await page.getByRole('button', { name: 'Cancelar execução' }).click();
  await expect(status(page)).toHaveText('Cancelado');
  expect(await systemNotifications(page)).toHaveLength(1);
});

test('recarregar interrompe de verdade e oferece continuar', async ({ page }) => {
  await openApp(page);
  await program(page, 2, 5);
  await page.getByRole('button', { name: 'Iniciar agora' }).click();
  await expect(page.getByTestId('run-progress')).toHaveText('1 de 2 disparos');
  // O contador sobe na reserva; o valor só soma depois que a API responde.
  await expect(page.getByTestId('run-value')).toHaveText('R$ 19,90');
  await page.reload();
  await expect(status(page)).toHaveText('Interrompido pelo sistema');
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(status(page)).toHaveText('Concluído');
  expect(await systemNotifications(page)).toHaveLength(2);
});

test('duas abas não duplicam e a segunda assume quando a primeira fecha', async ({ page, context }) => {
  await openApp(page);
  const second = await context.newPage();
  await openApp(second);
  await second.waitForTimeout(3_200);
  await program(page, 4, 5);
  await page.getByRole('button', { name: 'Iniciar agora' }).click();
  await expect(second.getByTestId('run-progress')).toHaveText('2 de 4 disparos', { timeout: 10_000 });
  await page.close();
  await expect(status(second)).toHaveText('Concluído', { timeout: 20_000 });
  const shown = await systemNotifications(second);
  expect(shown).toHaveLength(4);
  expect(new Set(shown.map((item) => item.tag)).size).toBe(4);
});

test('modo manual dispara a cada toque', async ({ page }) => {
  await openApp(page, 'notificacoes');
  await page.getByText('Manual', { exact: true }).click();
  await page.getByLabel('Notificações individuais').fill('2');
  await page.getByRole('button', { name: 'Iniciar agora' }).click();
  await page.getByRole('button', { name: 'Disparar' }).click();
  await expect(page.getByTestId('run-progress')).toHaveText('1 de 2 disparos');
  await page.waitForTimeout(1_600);
  await page.getByRole('button', { name: 'Disparar' }).click();
  await expect(status(page)).toHaveText('Concluído');
});

test('comissão, lista de valores e mensagem personalizada chegam à notificação', async ({ page }) => {
  await openApp(page, 'notificacoes');
  await page.getByText('Apenas comissão').click();
  await page.getByText('Pix aprovado', { exact: true }).click();
  await page.getByText('Mensagem personalizada', { exact: true }).click();
  await page.getByLabel('Mensagem personalizada').last().fill('Boa! {tipo} de {valor}');
  await page.getByText('Lista', { exact: true }).click();
  await page.getByLabel('Valor 1 da lista').fill('2790');
  await page.getByLabel('Novo valor').fill('9790');
  await page.getByRole('button', { name: 'Adicionar' }).click();
  await expect(page.getByLabel('Valor 2 da lista')).toHaveValue('R$ 97,90');
  await expect(page.getByTestId('preview-body')).toContainText('Boa! Comissão de R$ 27,90');
  await page.getByRole('button', { name: 'Enviar teste pelo sistema' }).click();
  await expect(page.getByTestId('toast')).toContainText('Teste aceito');
  expect((await systemNotifications(page))[0]?.body).toBe('Boa! Comissão de R$ 27,90\nNotificação de demonstração.');
});

test('valores inválidos bloqueiam o início', async ({ page }) => {
  await openApp(page, 'notificacoes');
  await page.getByLabel('Notificações individuais').fill('501');
  await page.getByLabel('Tempo entre notificações').first().fill('1');
  await page.getByLabel('Valor de cada notificação').fill('0');
  await page.getByRole('button', { name: 'Iniciar agora' }).click();
  await expect(page.getByText('Corrija os campos destacados')).toBeVisible();
  await expect(page).toHaveURL(/notificacoes/);
  expect(await systemNotifications(page)).toHaveLength(0);
});

test('intervalo em horas, opções rápidas, previsão e persistência', async ({ page }) => {
  await openApp(page, 'notificacoes');
  const amount = page.getByLabel('Tempo entre notificações', { exact: true }).last();
  const unit = page.getByLabel('Unidade: Tempo entre notificações');
  const forecast = page.getByTestId('forecast');
  await page.getByLabel('Notificações individuais').fill('50');

  for (const [name, value, label] of [
    ['10 segundos', '10', 'segundos'], ['30 segundos', '30', 'segundos'], ['1 minuto', '1', 'minutos'],
    ['2 minutos', '2', 'minutos'], ['5 minutos', '5', 'minutos'], ['10 minutos', '10', 'minutos'],
    ['30 minutos', '30', 'minutos'], ['1 hora', '1', 'horas'],
  ] as const) {
    await page.getByRole('button', { name, exact: true }).click();
    await expect(amount).toHaveValue(value);
    await expect(unit.locator('option:checked')).toHaveText(label);
  }
  await page.getByRole('button', { name: '1 minuto', exact: true }).click();
  await expect(forecast).toContainText('49 min');
  await page.getByText('Após o intervalo', { exact: true }).click();
  await expect(forecast).toContainText('50 min');

  await unit.selectOption('horas');
  await amount.fill('1.5');
  await expect(amount).toHaveValue('1.5');
  await expect(forecast).toContainText('75 h');
  await amount.fill('25');
  await expect(page.getByText('Use intervalos entre 5 segundos e 24 horas.')).toBeVisible();
  await expect(forecast).toHaveCount(0);
  await amount.fill('2');
  await page.waitForTimeout(600);
  await page.reload();
  await expect(amount).toHaveValue('2');
  await expect(unit.locator('option:checked')).toHaveText('horas');
  await expect(page.getByLabel('Após o intervalo')).toBeChecked();
});

test('primeiro disparo após o intervalo: espera com contagem e depois emite', async ({ page }) => {
  await openApp(page);
  await program(page, 1, 5);
  await page.getByText('Após o intervalo', { exact: true }).click();
  await page.getByRole('button', { name: 'Iniciar agora' }).click();
  await expect(status(page)).toHaveText('Em execução');
  await expect(page.getByRole('timer')).toContainText('00:0');
  await expect(page.getByText('Término previsto')).toBeVisible();
  expect(await systemNotifications(page)).toHaveLength(0);
  await expect(status(page)).toHaveText('Concluído', { timeout: 10_000 });
  expect(await systemNotifications(page)).toHaveLength(1);
});

test('tudo pela tela inicial: tipo, valor, quantidade, intervalo e início', async ({ page }) => {
  await openApp(page);
  await page.getByText('Comissão', { exact: true }).click();
  await page.getByLabel('Valor de cada notificação').fill('2790');
  const quantity = page.getByLabel('Quantidade de notificações');
  await page.getByRole('button', { name: 'Aumentar quantidade' }).click();
  await expect(quantity).toHaveValue('15');
  await quantity.fill('2');
  await page.getByLabel('Intervalo').selectOption({ label: '10 segundos' });
  await expect(page.getByTestId('preview-body')).toContainText('Comissão: R$ 27,90');
  await expect(page.getByTestId('summary')).toHaveText('Total simulado de R$ 55,80 em 10 s');
  await page.getByRole('button', { name: 'Iniciar' }).click();
  await expect(status(page)).toHaveText('Em execução');
  await expect(status(page)).toHaveText('Concluído', { timeout: 15_000 });
  await expect(page.getByTestId('run-value')).toHaveText('R$ 55,80');
  await expect(page.getByRole('button', { name: 'Iniciar' })).toBeEnabled();
  expect((await systemNotifications(page)).map((item) => item.body.includes('Comissão: R$ 27,90'))).toEqual([true, true]);
});

test('quantidade inválida na tela inicial avisa e bloqueia', async ({ page }) => {
  await openApp(page);
  await page.getByLabel('Quantidade de notificações').fill('');
  await expect(page.getByText('Use uma quantidade entre 1 e 500.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Iniciar' })).toBeDisabled();
});
