import { expect, test } from '@playwright/test';

import { NEW_VISITOR } from '../visitor-state.js';

// T-219: who has not chosen a university is asked once, at the top of the list.
test.use({ storageState: NEW_VISITOR });

const PRODUCT_ID = process.env.E2E_PRODUCT_ID; // 'Arepa de queso'
const SELLER_ID = process.env.E2E_SELLER_ID; // 'Arepas El Parche'

const QUESTION = '¿En qué universidad estudias?';
const question = (page, name = QUESTION) => page.getByRole('group', { name });
// By value: a first visit goes through Clerk's development handshake, and the
// address can come back with its parameters in another order.
const isSearching = (product, category) => url =>
  url.searchParams.size === 2 &&
  url.searchParams.get('product') === product &&
  url.searchParams.get('category') === category;
const selector = page => page.getByRole('button', { name: /^Universidad:/ });

for (const [path, text] of [
  ['/antojos', QUESTION],
  ['/marketplace', QUESTION],
  ['/antojos/sellers/list', QUESTION],
  ['/en/antojos', 'Which university do you study at?'],
  ['/en/marketplace', 'Which university do you study at?'],
  ['/en/antojos/sellers/list', 'Which university do you study at?'],
]) {
  test(`${path} asks in the server's HTML`, async ({ request }) => {
    const html = (await (await request.get(path)).text()).replace(
      /<script[\s\S]*?<\/script>/g,
      ''
    );
    expect(html).toContain(text);
  });
}

test('the default list is in the HTML below the question', async ({ request }) => {
  const html = await (await request.get('/antojos')).text();
  expect(html.indexOf('Arepa de queso')).toBeGreaterThan(html.indexOf(QUESTION));
});

test('asked, answers with the keyboard, reloads: not asked again', async ({ page }) => {
  await page.goto('/antojos?product=mango&category=Frutas');
  await expect(question(page)).toBeVisible();
  await expect(page.getByText('Jugo de mango').first()).toBeVisible();
  await page.screenshot({ path: 'test-results/t-219-question.png' });

  await question(page).getByRole('button', { name: 'Universidad EIA' }).focus();
  await page.keyboard.press('Enter');

  await expect(question(page)).toHaveCount(0);
  await expect(selector(page)).toContainText('Universidad EIA');
  await expect(page.getByText('Jugo de mango')).toHaveCount(0);
  await expect(page.getByRole('heading', { level: 2 }).first()).toBeFocused();
  await expect(page.getByRole('status').filter({ hasText: 'Universidad EIA' })).toHaveCount(1);
  // What was being looked for is still there.
  await expect(page).toHaveURL(isSearching('mango', 'Frutas'));
  await expect(page.getByRole('textbox')).toHaveValue('mango');

  await page.reload();
  await expect(selector(page)).toContainText('Universidad EIA');
  await expect(question(page)).toHaveCount(0);
  await page.goto('/marketplace');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(question(page)).toHaveCount(0);
});

test('"Ahora no" keeps the list and does not ask again', async ({ page }) => {
  await page.goto('/antojos');
  await question(page).getByRole('button', { name: 'Ahora no' }).click();

  await expect(question(page)).toHaveCount(0);
  await expect(page.getByText('Arepa de queso').first()).toBeVisible();
  await page.reload();
  await expect(selector(page)).toContainText('Universidad EAFIT');
  await expect(question(page)).toHaveCount(0);
});

test('a link to one product or one seller never asks', async ({ page }) => {
  for (const path of [
    `/antojos/${PRODUCT_ID}`,
    `/antojos/sellers/${SELLER_ID}`,
    `/antojos?producto=${PRODUCT_ID}`,
  ]) {
    await page.goto(path);
    await expect(page.getByRole('heading', { name: /^Arepa/ }).first()).toBeVisible();
    await expect(page.getByText(QUESTION)).toHaveCount(0);
  }
});

// T-153: every seeded product is at the default university, so this one is moved.
const moveProduct = page =>
  page.route(`**/api/products/${PRODUCT_ID}`, async route => {
    const response = await route.fetch();
    const product = await response.json();
    product.sellerId.university = 'Universidad EIA';
    await route.fulfill({ response, json: product });
  });

test('a shared product leaves its university behind it, without saving it', async ({ page }) => {
  await moveProduct(page);
  await page.goto(`/antojos?producto=${PRODUCT_ID}`);
  await expect(page.getByRole('heading', { name: 'Arepa de queso' })).toBeVisible();
  await page.keyboard.press('Escape');

  await expect(selector(page)).toContainText('Universidad EIA');
  await expect(page.getByText('Todavía no hay productos en la Universidad EIA')).toBeVisible();
  expect((await page.context().cookies()).map(({ name }) => name)).not.toContain(
    'selectedUniversity'
  );
});

test('a shared product does not move who already chose', async ({ page }) => {
  await page.goto('/antojos');
  await question(page).getByRole('button', { name: 'Universidad Nacional' }).click();

  await moveProduct(page);
  await page.goto(`/antojos?producto=${PRODUCT_ID}`);
  await expect(page.getByRole('heading', { name: 'Arepa de queso' })).toBeVisible();
  await page.keyboard.press('Escape');

  await expect(selector(page)).toContainText('Universidad Nacional');
});

test('who chose before the cookie existed never sees it', async ({ page }) => {
  await page.addInitScript(() => {
    window.localStorage.setItem('selectedUniversity', JSON.stringify('Universidad EIA'));
  });
  // No React, so this is what the server's HTML looks like on its own.
  await page.route(/\/_next\/static\/.*\.js/, route => route.abort());
  await page.goto('/antojos', { waitUntil: 'domcontentloaded' });
  await expect(page.getByText(QUESTION)).toBeAttached();
  await expect(page.getByText(QUESTION)).toBeHidden();
});

test.describe('an empty list', () => {
  test('a university with nothing yet says so, and leads somewhere', async ({ page }) => {
    await page.goto('/antojos');
    await question(page).getByRole('button', { name: 'Universidad EIA' }).click();

    await expect(page.getByText('Todavía no hay productos en la Universidad EIA')).toBeVisible();
    await expect(
      page.locator('.drawer-content').getByRole('link', { name: 'Quiero ser vendedor' })
    ).toHaveAttribute('href', '/antojos/sellers/register');

    await page.getByRole('button', { name: 'Ver otra universidad' }).click();
    await expect(page.getByRole('listbox', { name: 'Universidad:' })).toBeFocused();
    await page.getByRole('option', { name: 'Universidad EAFIT' }).click();
    await expect(page.getByText('Arepa de queso').first()).toBeVisible();

    await page.goto('/antojos/sellers/list');
    await expect(page.getByText('Arepas El Parche').first()).toBeVisible();
    await selector(page).click();
    await page.getByRole('option', { name: 'Universidad EIA' }).click();
    await expect(
      page.getByText('Todavía no hay vendedores de antojos en la Universidad EIA')
    ).toBeVisible();
  });

  test('a search with no results says what was searched, and clears it', async ({ page }) => {
    await page.goto('/antojos?product=sushi&category=Dulces');
    await expect(
      page.getByText('No hay resultados en la Universidad EAFIT para: “sushi”, Dulces')
    ).toBeVisible();

    await page.getByRole('button', { name: 'Borrar búsqueda y filtros' }).click();

    await expect(page.getByText('Arepa de queso').first()).toBeVisible();
    await expect(page.getByRole('textbox')).toHaveValue('');
    await expect(page).not.toHaveURL(/product|category/);
    // Back brings the search again, box included.
    await page.goBack();
    await expect(page).toHaveURL(isSearching('sushi', 'Dulces'));
    await expect(page.getByRole('textbox')).toHaveValue('sushi');
  });
});
