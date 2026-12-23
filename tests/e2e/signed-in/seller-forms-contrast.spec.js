import { expect, test } from '@playwright/test';

import { edgeContrastInPage } from '../edge-contrast.js';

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
