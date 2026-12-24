import { expect, test } from '@playwright/test';

const PRODUCTS = '/antojos/sellers/products/edit';
const PRODUCT = `/antojos/${process.env.E2E_PRODUCT_ID}`;
const CLOSED_TODAY = /^Cerrado (?:hoy · abre |por hoy$)/;

const savesStore = page =>
  page.waitForResponse(
    response =>
      response.request().method() === 'PUT' &&
      new URL(response.url()).pathname.startsWith('/api/sellers/')
  );

const press = async (page, name) => {
  const [saved] = await Promise.all([
    savesStore(page),
    page.getByRole('button', { name, exact: true }).click(),
  ]);
  expect(saved.status()).toBe(200);
};

// The other specs share this store: leave it open, also after a failure.
test.afterEach(async ({ page }) => {
  await page.goto(PRODUCTS);
  const close = page.getByRole('button', { name: 'Cerrar por hoy', exact: true });
  const reopen = page.getByRole('button', { name: 'Volver a abrir', exact: true });
  await expect(close.or(reopen)).toBeVisible();
  if (await reopen.isVisible()) await press(page, 'Volver a abrir');
});

// T-218. The old switch said "off" to the seller while buyers still read
// "Disponible", so this reads what a buyer with no session sees.
test('"Cerrar por hoy" closes the store for buyers until the seller reopens it', async ({
  page,
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({ baseURL, storageState: { cookies: [], origins: [] } });
  const buyer = await context.newPage();

  await page.goto(PRODUCTS);
  await press(page, 'Cerrar por hoy');
  await expect(page.getByRole('status').filter({ hasText: 'Cerrada por hoy' })).toBeVisible();
  await page.screenshot({ path: 'test-results/close-today-seller.png' });

  await page.reload();
  await expect(page.getByRole('button', { name: 'Volver a abrir', exact: true })).toBeVisible();

  await buyer.goto(PRODUCT);
  await expect(buyer.getByText(CLOSED_TODAY).first()).toBeVisible();

  await buyer.goto('/antojos');
  const card = buyer.getByText('Arepa de queso', { exact: true });
  await expect(card).toBeVisible();
  await expect(buyer.getByText(CLOSED_TODAY).first()).toBeVisible();
  await buyer.screenshot({ path: 'test-results/close-today-buyer.png' });

  await buyer.goto('/antojos?availability=available');
  await expect(buyer.getByRole('button', { name: 'Borrar búsqueda y filtros' })).toBeVisible();
  await expect(card).toHaveCount(0);

  await buyer.goto('/antojos/sellers/list');
  await expect(buyer.getByText('Arepas El Parche', { exact: true })).toBeVisible();
  await expect(buyer.getByText(CLOSED_TODAY).first()).toBeVisible();

  await press(page, 'Volver a abrir');
  await buyer.goto(PRODUCT);
  await expect(buyer.getByRole('heading', { name: 'Arepa de queso' }).first()).toBeVisible();
  await expect(buyer.getByText(CLOSED_TODAY)).toHaveCount(0);
  await context.close();
});
