import { expect, test } from '@playwright/test';

// T-201 (audit T-195, R9): the photo input was display:none, so without a mouse
// a seller could not add a photo, and a product needs one. The upload is
// answered here: the suite must not write to ImageKit, which is shared.
const PHOTO = 'https://ik.imagekit.io/seed/t-201.jpg';
const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64'
);

test('a photo is added and removed with the keyboard alone (T-201)', async ({ page }) => {
  await page.route('**/api/images', route =>
    route.fulfill({
      json: route.request().method() === 'POST' ? { url: PHOTO, fileId: 't-201' } : {},
    })
  );
  await page.route(PHOTO, route => route.fulfill({ contentType: 'image/png', body: PIXEL }));

  await page.goto('/antojos/product/add');
  const add = page.getByLabel('Agregar foto');
  await page.getByLabel('Descripción').focus();
  await page.keyboard.press('Tab');
  await expect(add).toBeFocused();

  // The input itself is hidden: the ring is drawn on its tile.
  const tile = page.locator('div.border-dashed').filter({ has: add });
  await expect(tile).toHaveCSS('outline-style', 'solid');
  await expect(tile).toHaveCSS('outline-width', '2px');

  const chooser = page.waitForEvent('filechooser');
  // Not Enter: headless Chromium sometimes opens no chooser for it, even on a
  // bare file input.
  await page.keyboard.press('Space');
  await (await chooser).setFiles({ name: 'foto.png', mimeType: 'image/png', buffer: PIXEL });

  const remove = page.getByRole('button', { name: 'Quitar imagen 1' });
  await expect(remove).toBeVisible();
  await expect(add).toBeFocused();

  await page.keyboard.press('Shift+Tab');
  await expect(remove).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(remove).toHaveCount(0);
  await expect(add).toBeFocused();
});
