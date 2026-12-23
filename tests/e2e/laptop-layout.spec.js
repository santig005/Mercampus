import { expect, test } from '@playwright/test';

// T-215: the lists and the detail pages between a tablet and a laptop.
const PRODUCT_ID = process.env.E2E_PRODUCT_ID;
const SELLER_ID = process.env.E2E_SELLER_ID;

const cardBoxes = page =>
  page.locator('h2 > a[href^="/antojos/"]').evaluateAll(links =>
    links.map(link => {
      const { x, y, width } = link.closest('.drop-shadow-md').getBoundingClientRect();
      return { x: Math.round(x), y: Math.round(y), width };
    })
  );

for (const [width, columns] of [
  [390, 1],
  [768, 2],
  [1280, 3],
  [1440, 3],
]) {
  test(`products at ${width}px: ${columns} per row, read in the order they are seen`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/antojos');
    // The list animates its cards in; `toPass` waits for them to be in place.
    await expect(async () => {
      const boxes = await cardBoxes(page);
      expect(boxes.length).toBeGreaterThanOrEqual(12);
      expect(new Set(boxes.map(({ x }) => x)).size).toBe(columns);
      expect(Math.min(...boxes.map(box => box.width))).toBeGreaterThanOrEqual(340);
      expect(boxes).toEqual([...boxes].sort((a, b) => a.y - b.y || a.x - b.x));
    }).toPass();
  });
}

test('a card answers the mouse, except with reduced motion', async ({ page }) => {
  await page.goto('/antojos');
  const card = page
    .locator('.drop-shadow-md')
    .filter({ has: page.getByRole('link', { name: 'Arepa de queso', exact: true }) });
  const transform = () => card.evaluate(node => new DOMMatrix(getComputedStyle(node).transform).m42);

  await card.hover();
  await expect.poll(transform).toBe(-2);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(transform).toBe(0);
});

for (const [name, path, dialog] of [
  ['product', `/antojos/${PRODUCT_ID}`, '#product_modal'],
  ['seller', `/antojos/sellers/${SELLER_ID}`, '#seller_page'],
]) {
  for (const width of [768, 1280]) {
    test(`${name} page at ${width}px: a centred column down to the bar, and a real photo`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(path);
      const content = page.locator(`${dialog} > .modal-box`);
      await expect(content).toBeVisible();

      const box = await content.boundingBox();
      const bar = await page.locator(`${dialog} > [data-contact-bar]`).boundingBox();
      expect(box.width).toBeLessThan(900);
      expect(box.x + box.width / 2).toBeCloseTo(width / 2, 0);
      expect(box.y).toBeCloseTo(0, 0);
      expect(box.y + box.height).toBeCloseTo(bar.y, 0);
      expect(bar.width).toBeCloseTo(box.width, 0);

      const photo = await content.getByRole('button', { name: 'Ampliar foto 1' }).boundingBox();
      expect(photo.width / photo.height).toBeLessThan(1.8);
    });
  }
}
