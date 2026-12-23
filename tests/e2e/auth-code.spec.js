import { expect, test } from '@playwright/test';

import { standInForClerk } from './clerk-stand-in.js';
import { edgeContrastInPage } from './edge-contrast.js';

// T-217: the boxes of the emailed code. Clerk is a stand-in, because reaching
// them for real takes an email.
const FLOWS = {
  'sign-up': async page => {
    await page.goto('/auth/register');
    await page.getByLabel('Nombre completo').fill('Ana Gómez');
    await page.getByLabel('Correo Electrónico').fill('ana@example.com');
    for (const password of await page.locator('input[type=password]').all()) {
      await password.fill('Abcdef123');
    }
    await page.getByRole('button', { name: 'Registrarse' }).click();
  },
  recovery: async page => {
    await page.goto('/auth/login');
    await page.getByRole('button', { name: /Recupérala/ }).click();
    const dialog = page.locator('#forgot_password');
    await dialog.locator('input[type=email]').fill('ana@example.com');
    await dialog.getByRole('button', { name: 'Enviar código de verificación' }).click();
  },
};

const boxesOf = page => page.getByLabel(/^Dígito \d de 6 del código$/);
const codeIn = async page =>
  (await boxesOf(page).evaluateAll(boxes => boxes.map(box => box.value))).join('');

for (const [name, open] of Object.entries(FLOWS)) {
  test.describe(`code boxes, ${name} (T-217)`, () => {
    test.use({ viewport: { width: 390, height: 844 } });

    test('are typed, deleted backwards, and filled by the keyboard at once', async ({ page }) => {
      await standInForClerk(page);
      await open(page);
      const boxes = boxesOf(page);
      await expect(boxes).toHaveCount(6);
      await expect(boxes.first()).toHaveAttribute('autocomplete', 'one-time-code');

      await boxes.first().click();
      await page.keyboard.type('987654');
      expect(await codeIn(page)).toBe('987654');
      await expect(boxes.last()).toBeFocused();

      // One to empty each box and one to leave it.
      for (let i = 0; i < 11; i++) await page.keyboard.press('Backspace');
      expect(await codeIn(page)).toBe('');
      await expect(boxes.first()).toBeFocused();

      // A single input event, as a phone's keyboard sends an offered code.
      await page.keyboard.insertText('123456');
      expect(await codeIn(page)).toBe('123456');
      await expect(boxes.last()).toBeFocused();

      if (name === 'sign-up') {
        await page.getByRole('button', { name: 'Verificar' }).click();
        await expect.poll(() => page.evaluate(() => window.sentCode)).toBe('123456');
      }
    });

    for (const theme of ['light', 'dark']) {
      test(`have a visible edge, ${theme}`, async ({ page }) => {
        await page.addInitScript(value => window.localStorage.setItem('theme', value), theme);
        await standInForClerk(page);
        await open(page);
        const boxes = boxesOf(page);
        await expect(boxes).toHaveCount(6);
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
        // The one with focus has the ring instead.
        await boxes.last().evaluate(() => document.activeElement.blur());
        for (const box of await boxes.all()) {
          await expect
            .poll(() => box.evaluate(edgeContrastInPage), { message: 'box' })
            .toBeGreaterThanOrEqual(3);
        }
        await page.screenshot({ path: `test-results/t-217-code-${name}-${theme}.png` });
      });
    }
  });
}
