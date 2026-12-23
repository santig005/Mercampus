import { existsSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import sharp from 'sharp';

import { revealOnScroll, serveLocalImages, settle } from './settle.js';

// T-158: each screen, on a phone and a desktop, in both themes (the four
// projects in playwright.config.js). How to accept a change: README.md here.

const PRODUCT_ID = process.env.E2E_PRODUCT_ID;
const SELLER_ID = process.env.E2E_SELLER_ID;

// TEMPORARY - reverted in the next commit.
const measure = async (page, file, options) => {
  const baseline = `${__dirname}/baselines/${file}`;
  if (!existsSync(baseline)) return;
  const raw = input => sharp(input).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const now = await raw(await page.screenshot({ animations: 'disabled', ...options }));
  const old = await raw(baseline);
  let count = 0, max = 0, box = [1e9, 1e9, 0, 0];
  for (let i = 0; i < now.data.length; i += 3) {
    const delta = Math.max(...[0, 1, 2].map(c => Math.abs(now.data[i + c] - old.data[i + c])));
    if (!delta) continue;
    const x = (i / 3) % now.info.width, y = Math.floor(i / 3 / now.info.width);
    count += 1; max = Math.max(max, delta);
    box = [Math.min(box[0], x), Math.min(box[1], y), Math.max(box[2], x), Math.max(box[3], y)];
  }
  console.log(`MEASURE ${file} pixels=${count} maxDelta=${max} box=${count ? box : '-'}`);
};

const photograph = async (page, name, options) => {
  await settle(page);
  await measure(page, `${name}-${test.info().project.name}.png`, options);
  // Soft, so a test with two photographs reports both.
  await expect
    .soft(page)
    .toHaveScreenshot(`${name}-${test.info().project.name}.png`, options);
};

test.beforeEach(({ page }) => serveLocalImages(page));

const openIn = async (page, path) => {
  await page.goto(path);
  // Otherwise a theme that stopped following the OS would be photographed twice
  // in the same colours.
  await expect(page.locator('html')).toHaveAttribute(
    'data-theme',
    test.info().project.use.colorScheme
  );
};

test('landing', async ({ page }) => {
  await openIn(page, '/');
  await expect(page.getByRole('heading', { level: 1, name: 'Mercampus' })).toBeVisible();
  await revealOnScroll(page);
  // The topbar gets a background once scrolled; wait for it to lose it again.
  await expect(page.locator('header[data-scrolled]')).toHaveAttribute('data-scrolled', 'false');
  await photograph(page, 'landing', { fullPage: true });
});

test('antojos listing', async ({ page }) => {
  await openIn(page, '/antojos');
  for (const name of ['Arepa de queso', 'Buñuelo', 'Jugo de mango']) {
    await expect(page.getByRole('heading', { name })).toBeVisible();
  }
  await photograph(page, 'antojos');
});

test('marketplace listing', async ({ page }) => {
  await openIn(page, '/marketplace');
  await expect(page.getByRole('heading', { name: 'Termo Mercampus' })).toBeVisible();
  await photograph(page, 'marketplace');
});

test('product page', async ({ page }) => {
  await openIn(page, `/antojos/${PRODUCT_ID}`);
  await expect(page.getByRole('heading', { name: 'Arepa de queso' })).toBeVisible();
  await expect(page.getByText('Arepas El Parche').first()).toBeVisible();
  await expect(page.getByRole('cell', { name: '10:00' })).toBeVisible();
  await photograph(page, 'product');
});

test('seller page', async ({ page }) => {
  await openIn(page, `/antojos/sellers/${SELLER_ID}`);
  await expect(page.getByRole('heading', { name: 'Arepas El Parche' })).toBeVisible();
  const lastProduct = page.getByRole('heading', { name: 'Termo Mercampus' });
  await expect(lastProduct).toBeVisible();
  await photograph(page, 'seller');

  // The products sit below the fold, behind the fixed contact panel.
  await page
    .locator('#seller_page > .modal-box')
    .evaluate(box => box.scrollTo({ top: box.scrollHeight, behavior: 'instant' }));
  await expect(lastProduct).toBeInViewport();
  await photograph(page, 'seller-products');
});

test('login', async ({ page }) => {
  await openIn(page, '/auth/login');
  await expect(page.locator('input[type="email"]')).toBeVisible();
  await expect(page.locator('input[type="password"]')).toBeVisible();
  await photograph(page, 'login');
});
