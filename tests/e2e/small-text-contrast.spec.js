import { expect, test } from '@playwright/test';

import { lowContrastText } from './low-contrast.js';

// T-213. Finding 14 of T-209: the smallest text was also the palest.

// Still under 4.5:1, each in a file another task was changing. See
// docs/audits/t-213/README.md.
const KNOWN = [
  // The store's slogan on its own page (SellerPage.jsx).
  '.text-primary.bg-primary\\/10',
  // The links under the login and sign-up forms.
  'form ~ * .text-primary, form .text-primary',
];

const paths = () => [
  '/',
  '/antojos',
  '/marketplace',
  '/antojos/sellers/list',
  `/antojos/${process.env.E2E_PRODUCT_ID}`,
  `/antojos/sellers/${process.env.E2E_SELLER_ID}`,
  '/antojos/pqrs',
  '/auth/login',
  '/auth/register',
  '/foo',
];

for (const theme of ['light', 'dark']) {
  test(`small text can be read, ${theme} (T-213)`, async ({ page }) => {
    await page.addInitScript(value => localStorage.setItem('theme', value), theme);
    for (const path of paths()) {
      await page.goto(path);
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      await expect(page.locator('.loading')).toHaveCount(0);
      // Polled: the landing's text fades in.
      await expect.poll(() => page.evaluate(lowContrastText, KNOWN), { message: path }).toEqual([]);
    }
  });
}
