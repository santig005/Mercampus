import { expect, test } from '@playwright/test';

// T-213. With "reduce motion" things fade in where they are: nothing slides, and
// nothing is left invisible because its animation did not run.
const moved = page =>
  page.evaluate(
    () =>
      [...document.querySelectorAll('[style*="transform"]')].filter(element => {
        const { transform, opacity } = getComputedStyle(element);
        return Number(opacity) > 0.02 && !['none', 'matrix(1, 0, 0, 1, 0, 0)'].includes(transform);
      }).length
  );
const invisible = page =>
  page.evaluate(
    () =>
      [...document.querySelectorAll('[style*="opacity"]')].filter(
        element => getComputedStyle(element).opacity !== '1'
      ).length
  );

test('the landing respects "reduce motion" (T-213)', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect.poll(() => page.evaluate(() => document.body.scrollHeight)).toBeGreaterThan(3000);

  const height = await page.evaluate(() => document.body.scrollHeight);
  for (let y = 0; y <= height; y += 400) {
    await page.evaluate(to => window.scrollTo(0, to), y);
    for (let frame = 0; frame < 4; frame += 1) {
      expect(await moved(page), `moving at ${y}`).toBe(0);
      await page.waitForTimeout(50);
    }
  }
  await expect.poll(() => invisible(page)).toBe(0);
});
