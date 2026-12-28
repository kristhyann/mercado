import AxeBuilder from '@axe-core/playwright';
import { expect, goTo, openApp, test } from './helpers';

const ROUTES = ['inicio', 'plataformas', 'notificacoes', 'historico', 'configuracoes'];

for (const theme of ['light', 'dark'] as const) {
  test(`acessibilidade e largura em todas as telas (${theme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
    await openApp(page);
    const sizes = [320, 390, 768, 1280].map((width) => ({ width, height: 800 }));
    const original = page.viewportSize()!;
    for (const route of ROUTES) {
      await page.goto(`/#/${route}`);
      await expect(page.getByRole('main')).toBeVisible();
      for (const size of sizes) {
        await page.setViewportSize(size);
        // Compara com a largura pedida: a emulação móvel alarga o viewport e esconderia o transbordo.
        const overflowing = () =>
          page.evaluate(
            (width) =>
              [...document.querySelectorAll('nav *, main *')]
                .filter((node) => !node.closest('.sr-only') && node.getBoundingClientRect().right > width + 1)
                .map((node) => node.outerHTML.slice(0, 120)),
            size.width,
          );
        await expect.poll(overflowing, { message: `${route} em ${size.width}px`, timeout: 2_000 }).toEqual([]);
        const labels = await page.getByRole('navigation').getByRole('link').evaluateAll((links) =>
          links.filter((link) => link.scrollWidth > link.clientWidth).map((link) => link.textContent));
        expect(labels, `menu em ${size.width}px`).toEqual([]);
      }
      await page.setViewportSize(original);
      await page.waitForTimeout(50);
      const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
      expect(violations.map((item) => `${route}: ${item.id} ${item.nodes[0]?.html}`)).toEqual([]);
    }
  });
}

test('em um celular pequeno, Iniciar aparece sem rolar', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await openApp(page);
  await expect(page.getByRole('button', { name: 'Iniciar' })).toBeInViewport({ ratio: 1 });
});

for (const font of ['16px', '24px']) {
  test(`nome longo, valor máximo e letra de ${font} não vazam em 320 px`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await page.addInitScript((size) => {
      addEventListener('DOMContentLoaded', () => (document.documentElement.style.fontSize = size));
    }, font);
    await openApp(page, 'plataformas');
    await page.getByRole('button', { name: 'Editar Minha Plataforma' }).click();
    await page.getByLabel('Nome').fill('Supercalifragilisticexpialidocious Lojas');
    await page.getByLabel('Valor padrão').fill('100000000');
    const outside = () =>
      page.evaluate(() =>
        [...document.querySelectorAll('nav a, main *, dialog button')]
          .filter((item) => !item.closest('.sr-only') && item.getBoundingClientRect().right > innerWidth + 1)
          .map((item) => `${item.tagName} ${(item as HTMLElement).innerText.slice(0, 40)}`),
      );
    expect(await outside()).toEqual([]);
    await page.getByRole('button', { name: 'Salvar' }).click();
    for (const name of ['Plataformas', 'Notificações', 'Histórico', 'Configurações', 'Início']) {
      await goTo(page, name);
      await expect(page.getByRole('heading', { level: 1, name })).toBeAttached();
      expect(await outside(), name).toEqual([]);
      if (font === '16px' && name === 'Início') {
        // Em tamanho normal cada opção ocupa uma única linha.
        const label = await page.getByText('Intervalo', { exact: true }).boundingBox();
        const field = await page.getByLabel('Intervalo').boundingBox();
        expect(label!.y).toBeGreaterThan(field!.y);
      }
    }
  });
}
