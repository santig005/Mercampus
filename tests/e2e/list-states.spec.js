import { expect, test } from '@playwright/test';

// T-200: the lists when loading fails (R7). The
// first page comes from the server, so these change the sort order: from then
// on the browser asks the API, and the test decides the answer.
const sortByNewest = page => page.getByLabel('Ordenar productos').selectOption('newest');
const productCards = page => page.locator('a[href^="/antojos/"]');

test.describe('a list that fails to load (T-200)', () => {
  test('products: says so, is not "no products", and retrying brings them', async ({ page }) => {
    await page.goto('/antojos');
    await expect(productCards(page).first()).toBeVisible();
    await page.route('**/api/products?*', route => route.fulfill({ status: 500, body: '{}' }));
    await sortByNewest(page);

    const alert = page.getByRole('alert').filter({ hasText: 'No pudimos cargar los productos' });
    await expect(alert).toBeVisible();
    await expect(page.getByText('No se encontraron productos')).toHaveCount(0);

    await page.unroute('**/api/products?*');
    await alert.getByRole('button', { name: 'Reintentar' }).click();
    await expect(productCards(page).first()).toBeVisible();
    await expect(alert).toHaveCount(0);
  });

  test('products: a failed later page keeps the ones on screen', async ({ page }) => {
    await page.goto('/antojos');
    const laterPages = url => url.pathname === '/api/products' && url.searchParams.has('cursor');
    let asked = 0;
    await page.route(laterPages, route => {
      asked += 1;
      return route.abort();
    });
    await expect(productCards(page)).toHaveCount(12);
    await productCards(page).last().scrollIntoViewIfNeeded();

    const alert = page.getByRole('alert').filter({ hasText: 'No pudimos cargar más productos' });
    await expect(alert).toBeVisible();
    await expect(productCards(page)).toHaveCount(12);
    expect(asked).toBe(1);

    await page.unroute(laterPages);
    await alert.getByRole('button', { name: 'Reintentar' }).click();
    await expect(productCards(page)).toHaveCount(18);
    await expect(alert).toHaveCount(0);
  });

  test('sellers: says so, and retrying brings them', async ({ page }) => {
    await page.route('**/api/sellers?*', route => route.fulfill({ status: 500, body: '{}' }));
    await page.goto('/antojos/sellers/list');

    const alert = page.getByRole('alert').filter({ hasText: 'No pudimos cargar los vendedores' });
    await expect(alert).toBeVisible();
    await expect(page.getByText('No hay vendedores disponibles')).toHaveCount(0);

    await page.unroute('**/api/sellers?*');
    await alert.getByRole('button', { name: 'Reintentar' }).click();
    await expect(page.getByRole('link', { name: 'Arepas El Parche' })).toBeVisible();
  });
});
