import { expect, test } from '@playwright/test';

// T-215: the contact bar took 236px of every screen: 61% of a phone on its side
// and 52% of a laptop at 200% zoom.
const PRODUCT_ID = process.env.E2E_PRODUCT_ID;
const SELLER_ID = process.env.E2E_SELLER_ID;

const SCREENS = [
  ['product page', `/antojos/${PRODUCT_ID}`, '#product_modal'],
  ['seller page', `/antojos/sellers/${SELLER_ID}`, '#seller_page'],
  ['product dialog', `/antojos?producto=${PRODUCT_ID}`, '#product_modal_stack'],
  ['seller dialog', `/antojos?vendedor=${SELLER_ID}`, '#seller_modal_stack'],
];
const SIZES = [
  ['a phone', { width: 390, height: 844 }],
  ['a phone on its side', { width: 844, height: 390 }],
  ['a laptop at 200% zoom', { width: 640, height: 450 }],
  ['a laptop', { width: 1280, height: 800 }],
];

for (const [name, path, dialog] of SCREENS) {
  for (const [size, viewport] of SIZES) {
    test(`${name} on ${size}: a small bar that covers nothing`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.goto(path);
      const bar = page.locator(`${dialog} > [data-contact-bar]`);
      const content = page.locator(`${dialog} > .modal-box`);
      await expect(bar.getByRole('link')).toBeVisible();

      const { y, height } = await bar.boundingBox();
      expect(height).toBeGreaterThanOrEqual(72);
      expect(height).toBeLessThanOrEqual(88);
      expect(height / viewport.height).toBeLessThan(0.25);
      expect(y + height).toBeCloseTo(viewport.height, 0);

      const box = await content.boundingBox();
      expect(box.y + box.height).toBeLessThanOrEqual(y + 0.5);
      expect(await content.evaluate(node => node.scrollWidth - node.clientWidth)).toBe(0);
    });
  }

  test(`${name}: the actions that left the bar are 44px tall`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(path);
    const action = page.locator(dialog).getByRole('button', { name: 'Recomendar a un amigo' });
    await expect(action).toBeVisible();
    expect((await action.boundingBox()).height).toBeGreaterThanOrEqual(44);
  });

  test(`${name}: WhatsApp is reached with Tab, and Enter counts the contact`, async ({
    page,
    context,
  }) => {
    await context.route(/^https:\/\/(?:wa\.me|[^/]*whatsapp\.com)\//, route =>
      route.fulfill({ body: 'WhatsApp' })
    );
    // Not saved: the signed-in suite counts this same store's contacts.
    await page.route('**/api/contacts', route => route.fulfill({ status: 204 }));
    await page.goto(path);
    const link = page.locator(`${dialog} > [data-contact-bar]`).getByRole('link');
    await expect(link).toBeVisible();
    // A store's products arrive later, and are the last thing before the bar.
    if (/seller/.test(name)) {
      await expect(page.locator(`${dialog} h2 > a[href^="/antojos/"]`).first()).toBeVisible();
    }

    // From the last thing before the bar, so the test does not depend on how
    // many products the store has.
    await page
      .locator(`${dialog} > .modal-box`)
      .locator('a:visible, button:visible')
      .last()
      .focus();
    await page.keyboard.press('Tab');
    await expect(link).toBeFocused();

    const counted = page.waitForRequest('**/api/contacts');
    await page.keyboard.press('Enter');
    expect((await counted).postDataJSON()).toMatchObject({
      place: /page/.test(name)
        ? `${name.split(' ')[0]}_page`
        : `${name.split(' ')[0]}_modal`,
    });
  });
}
