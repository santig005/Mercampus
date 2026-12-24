import { expect, test } from '@playwright/test';

// T-222: opening the login or the register page with a session.
for (const [from, to] of [
  ['/auth/login', '/antojos'],
  ['/en/auth/register', '/en/antojos'],
  ['/auth/login?redirect_url=%2Fantojos%2Fsellers%2Fschedules', '/antojos/sellers/schedules'],
]) {
  test(`${from} goes to ${to}`, async ({ page, baseURL }) => {
    await page.goto(from);
    await expect(page).toHaveURL(`${baseURL}${to}`);
    await expect(page.locator('input[type="password"]')).toHaveCount(0);
  });
}
