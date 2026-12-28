import { expect, type Page, test as base } from '@playwright/test';

/** Falha o teste se a página registrar erro de console, exceção ou violação de CSP. */
export const test = base.extend<{ problems: string[] }>({
  problems: [
    async ({ context }, use) => {
      const problems: string[] = [];
      context.on('console', (message) => {
        if (message.type() === 'error' || message.type() === 'warning') problems.push(message.text());
      });
      context.on('weberror', (error) => problems.push(String(error.error())));
      await use(problems);
      expect(problems).toEqual([]);
    },
    { auto: true },
  ],
});
export { expect };

export async function openApp(page: Page, route = 'inicio'): Promise<void> {
  await page.goto(`/#/${route}`);
  await expect(page.getByRole('navigation')).toBeVisible();
  await page.evaluate(() => navigator.serviceWorker.ready);
}

export const goTo = (page: Page, name: string) =>
  page.getByRole('navigation').getByRole('link', { name, exact: true }).click();

/** Notificações que o próprio navegador diz estarem na bandeja. */
export const systemNotifications = (page: Page) =>
  page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready;
    return (await registration.getNotifications()).map(({ title, body, tag, icon, silent }) => ({
      title, body, tag, icon, silent,
    }));
  });

export const status = (page: Page) => page.getByTestId('run-status');
