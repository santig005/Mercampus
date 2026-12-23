import { expect, test } from '@playwright/test';

import { standInForClerk } from './clerk-stand-in.js';

// T-217: with Clerk ready before React, the first browser render was the form
// where the server had sent the spinner. React then rendered the whole document
// again, and <html> lost the theme the script in the root layout had set.
test.use({ colorScheme: 'dark' });

for (const path of ['/auth/login', '/auth/register', '/en/auth/login']) {
  for (const ready of ['at once', 'late', 'never']) {
    test(`${path} hydrates and keeps the theme, with Clerk ready ${ready}`, async ({ page }) => {
      const errors = [];
      page.on('console', message => message.type() === 'error' && errors.push(message.text()));
      page.on('pageerror', error => errors.push(error.message));
      await standInForClerk(page, ready);
      await page.goto(path);

      const password = page.locator('input[type=password]').first();
      if (ready === 'never') {
        await page.waitForLoadState('networkidle');
        await expect(page.locator('.loading-infinity')).toBeVisible();
        await expect(password).toHaveCount(0);
      } else {
        await expect(password).toBeVisible();
        await expect(page.locator('.loading-infinity')).toHaveCount(0);
      }

      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
      expect(errors.filter(text => /hydrat|Minified React error/i.test(text))).toEqual([]);
    });
  }
}
