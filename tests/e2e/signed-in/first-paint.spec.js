import { expect, test } from '@playwright/test';

// T-163: pages no longer wait for Clerk's script, so what a signed-in visitor
// sees before it arrives has to be right already. The script is blocked here,
// which freezes the page in that moment.
test('signed in: no signed-out flash while Clerk loads', async ({ page }) => {
  await page.route(/clerk-js|clerk\.browser/, route => route.abort());
  await page.goto('/antojos');

  await expect(page.getByRole('heading', { level: 1 })).toContainText('Hola');
  await expect(page.getByRole('link', { name: 'Iniciar sesión' })).toHaveCount(0);
  await page.screenshot({ path: 'test-results/t-163-signed-in-before-clerk.png' });
});
