import { expect, test } from '@playwright/test';

// T-213. On a laptop the hour was cut at "08:(", with no AM or PM to tell a
// morning from an evening. Only seen with a 12-hour clock, the one in Colombia.
test.use({ locale: 'en-US' });

for (const width of [390, 768, 1024, 1440]) {
  test(`the whole hour fits at ${width}px (T-213)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/antojos/sellers/schedules');
    const hours = page.locator('input[type="time"]');
    await expect(hours.first()).toBeVisible();

    for (const hour of await hours.all()) {
      const { given, needed, right, edge } = await hour.evaluate(input => {
        const free = input.cloneNode();
        free.value = '22:58';
        free.className = 'input input-bordered';
        free.style.cssText = 'position: absolute; width: auto';
        input.after(free);
        const needed = free.offsetWidth;
        free.remove();
        return {
          needed,
          given: input.offsetWidth,
          right: input.getBoundingClientRect().right,
          edge: input.closest('[role=group]').getBoundingClientRect().right,
        };
      });
      expect(given).toBeGreaterThanOrEqual(needed);
      expect(right).toBeLessThanOrEqual(edge);
    }
  });
}
