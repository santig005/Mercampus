import { expect, test } from '@playwright/test';

// T-205: the edge is all that tells these quiet buttons from the page, and in
// the dark theme it measured 1.0-1.1:1. WCAG 1.4.11 asks for 3:1. Measured on
// the painted colours, not on class names (see T-100 in CLAUDE.md).
function edgeContrastInPage(element) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  const luminance = colors => {
    for (const color of colors) {
      context.fillStyle = color;
      context.fillRect(0, 0, 1, 1);
    }
    const [r, g, b] = [...context.getImageData(0, 0, 1, 1).data].slice(0, 3).map(value => {
      const s = value / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };

  const surfaces = [];
  for (let node = element.parentElement; node; node = node.parentElement) {
    surfaces.unshift(getComputedStyle(node).backgroundColor);
  }
  const { backgroundColor, borderTopColor } = getComputedStyle(element);
  const page = luminance(['white', ...surfaces]);
  const edge = luminance(['white', ...surfaces, backgroundColor, borderTopColor]);
  return (Math.max(page, edge) + 0.05) / (Math.min(page, edge) + 0.05);
}

for (const theme of ['light', 'dark']) {
  test.describe(`seller forms, ${theme} (T-205)`, () => {
    test.beforeEach(async ({ page }) => {
      await page.addInitScript(value => window.localStorage.setItem('theme', value), theme);
    });

    test('the photo tile and the "open now" buttons have a visible edge', async ({ page }) => {
      await page.goto('/antojos/product/add');
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      const tile = page
        .locator('div.border-dashed')
        .filter({ has: page.getByLabel('Agregar foto') });
      await expect(tile).toBeVisible();
      expect(await tile.evaluate(edgeContrastInPage), 'photo tile').toBeGreaterThanOrEqual(3);

      await page.goto('/antojos/sellers/profile/edit');
      const openers = page.getByRole('button', { name: /^Abrir \dh$/ });
      await expect(openers).toHaveCount(3);
      for (const opener of await openers.all()) {
        expect(await opener.evaluate(edgeContrastInPage), 'open now').toBeGreaterThanOrEqual(3);
      }
    });

    test('the selects and the university selector have a visible edge (T-210)', async ({
      page,
    }) => {
      await page.goto('/antojos/product/add');
      const selects = page.locator('.Selecciona__control');
      await expect(selects).toHaveCount(2);
      for (const select of await selects.all()) {
        expect(await select.evaluate(edgeContrastInPage), 'select').toBeGreaterThanOrEqual(3);
      }

      await page.goto('/antojos/sellers/profile/edit');
      // The header's, which the public pages share, and the form's.
      const universities = page.getByRole('button', { name: /^Universidad:/ });
      await expect(universities).toHaveCount(2);
      for (const university of await universities.all()) {
        expect(await university.evaluate(edgeContrastInPage), 'university').toBeGreaterThanOrEqual(3);
      }
    });

    test('the error dialog is aligned with its list on a phone', async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto('/antojos/product/add');
      await page.getByRole('button', { name: 'Subir Producto' }).click();
      const alert = page.locator('#errors [role=alert]');
      await expect(alert).toBeVisible();
      await expect(alert).toHaveCSS('text-align', 'left');
    });
  });
}
