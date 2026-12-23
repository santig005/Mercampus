import { expect, test } from '@playwright/test';

const PANEL = '/antojos/sellers/panel';
const PRODUCT = `/antojos/${process.env.E2E_PRODUCT_ID}`;

// WhatsApp is never contacted.
const blockWhatsApp = context =>
  context.route(/^https:\/\/(?:wa\.me|[^/]*whatsapp\.com)\//, route =>
    route.fulfill({ status: 200, contentType: 'text/html', body: 'WhatsApp' })
  );

// Taps the button of the product page. Resolves when the count was answered.
const tapWhatsApp = async page => {
  await page.goto(PRODUCT);
  const [popup, counted] = await Promise.all([
    page.waitForEvent('popup'),
    page.waitForResponse(response => new URL(response.url()).pathname === '/api/contacts'),
    page.getByRole('link', { name: /^Contactar a .+ por WhatsApp$/ }).click(),
  ]);
  await popup.waitForURL(/^https:\/\/wa\.me\/\+573001234567\?text=/);
  expect(counted.status()).toBe(204);
};

// T-144. From the tap of a visitor to the number the seller reads. This session
// owns the store, so its own tap must not move that number.
test('a tap by a visitor reaches the seller, and the seller’s own does not', async ({
  page,
  context,
  browser,
  baseURL,
}) => {
  const count = async () => {
    await page.goto(PANEL);
    await expect(page.getByRole('heading', { level: 1, name: 'Contactos por WhatsApp' })).toBeVisible();
    const week = page.getByRole('heading', { name: /en WhatsApp esta semana/ });
    return (await week.count()) ? Number.parseInt(await week.innerText(), 10) : 0;
  };
  await blockWhatsApp(context);
  const before = await count();
  await page.screenshot({ path: 'test-results/seller-panel-before.png' });

  await tapWhatsApp(page);
  expect(await count()).toBe(before);

  const visitor = await browser.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
  await blockWhatsApp(visitor);
  await tapWhatsApp(await visitor.newPage());
  await visitor.close();

  expect(await count()).toBe(before + 1);
  await expect(page.getByText('Arepa de queso')).toBeVisible();
  await page.screenshot({ path: 'test-results/seller-panel-after.png' });
});
