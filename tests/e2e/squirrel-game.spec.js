import { expect, test } from '@playwright/test';

// T-224. The rules are covered by tests/unit/squirrel-game-engine.test.js; this
// is the screen around them. On track 777 the first row blocks the middle lane.
const TRACK = '/antojos/game?reto=ll&meta=90000';
const button = (page, name) => page.getByRole('button', { name, exact: true });

test('a game from start to end, with the record kept', async ({ page }, testInfo) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));

  await page.goto(TRACK);
  await expect(page.getByText('Te retaron: supera 90000 puntos en esta misma pista.')).toBeVisible();
  await button(page, 'Jugar').click();
  await expect(page.getByRole('application')).toBeFocused();

  // Nobody moves the squirrel: it hits something.
  await expect(button(page, 'Jugar otra vez')).toBeFocused({ timeout: 30_000 });
  await expect(page.getByRole('status').filter({ hasText: '¡Nuevo récord!' })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('game-over.png') });

  await page.reload();
  await expect(page.getByText(/^Tu récord: [1-9]\d*$/)).toBeVisible();
  expect(errors).toEqual([]);
});

test('Escape pauses, and the game waits', async ({ page }) => {
  await page.goto(TRACK);
  await button(page, 'Jugar').click();
  await page.keyboard.press('Escape');

  await expect(page.getByText('En pausa')).toBeVisible();
  // Longer than it takes to hit something: a paused game must not end.
  await page.waitForTimeout(5000);
  await expect(button(page, 'Jugar otra vez')).toHaveCount(0);
  await button(page, 'Seguir').click();
  await expect(button(page, 'Jugar otra vez')).toBeVisible({ timeout: 30_000 });
});

test('its clothes can be taken off and put on, and stay that way', async ({ page }) => {
  await page.goto(TRACK);
  await expect(page.getByText(/^Tu ropa/)).toHaveCount(0);
  await page.evaluate(() =>
    localStorage.setItem(
      'squirrelWardrobe',
      JSON.stringify({ owned: ['cap', 'crown', 'glasses'], on: ['cap', 'glasses'] })
    )
  );
  await page.reload();

  await expect(page.getByText(/^Tu ropa: 3 de 7/)).toBeVisible();
  await expect(button(page, 'Gorra')).toHaveAttribute('aria-pressed', 'true');
  // One thing on its head: the crown takes the place of the cap.
  await button(page, 'Corona').click();
  await expect(button(page, 'Gorra')).toHaveAttribute('aria-pressed', 'false');
  await button(page, 'Gafas').click();

  await page.reload();
  await expect(button(page, 'Corona')).toHaveAttribute('aria-pressed', 'true');
  await expect(button(page, 'Gafas')).toHaveAttribute('aria-pressed', 'false');
  await expect(button(page, 'Mochila')).toHaveCount(0);
});

test('the button challenges a friend on the same track', async ({ page }) => {
  await page.addInitScript(() => {
    window.open = url => {
      window.openedUrl = url;
      return null;
    };
  });
  await page.goto(TRACK);
  await button(page, 'Jugar').click();
  await button(page, 'Retar a un amigo').click({ timeout: 30_000 });

  const url = new URL(await page.evaluate(() => window.openedUrl));
  expect(url.host).toBe('wa.me');
  expect(url.searchParams.get('text')).toMatch(/\/antojos\/game\?reto=ll&meta=\d+$/);
});
