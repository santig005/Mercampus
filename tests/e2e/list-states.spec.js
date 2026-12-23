import { expect, test } from '@playwright/test';

// T-200: the lists when loading fails (R7) and when names are long (R12). The
// first page comes from the server, so these change the sort order: from then
// on the browser asks the API, and the test decides the answer.
const sortByNewest = page => page.getByLabel('Ordenar productos').selectOption('newest');
// Inside its heading: the sidebar has /antojos/ links too.
const productCards = page => page.locator('h2 > a[href^="/antojos/"]');

test.describe('a list that fails to load (T-200)', () => {
  test('products: says so, is not "no products", and retrying brings them', async ({ page }) => {
    await page.goto('/antojos');
    await expect(productCards(page).first()).toBeVisible();
    await page.route('**/api/products?*', route => route.fulfill({ status: 500, body: '{}' }));
    await sortByNewest(page);

    const alert = page.getByRole('alert').filter({ hasText: 'No pudimos cargar los productos' });
    await expect(alert).toBeVisible();
    await expect(page.getByText(/Todavía no hay productos|No hay resultados/)).toHaveCount(0);

    await page.unroute('**/api/products?*');
    await alert.getByRole('button', { name: 'Reintentar' }).click();
    await expect(productCards(page).first()).toBeVisible();
    await expect(alert).toHaveCount(0);
  });

  test('products: a failed later page keeps the ones on screen', async ({ page }) => {
    // T-215: at this size the second page needs the scroll. On a laptop the first
    // one fits in three columns, and the next is asked for at once.
    await page.setViewportSize({ width: 390, height: 844 });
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
    await expect(page.getByText(/Todavía no hay vendedores/)).toHaveCount(0);

    await page.unroute('**/api/sellers?*');
    await alert.getByRole('button', { name: 'Reintentar' }).click();
    await expect(page.getByRole('link', { name: 'Arepas El Parche' })).toBeVisible();
  });
});

const LONG = 'Hamburguesa artesanal doble carne con queso cheddar, tocineta y papas a la francesa';

// Every text of the card ends inside it, and `heading` is cut with "...".
const expectToFit = async (page, heading) => {
  const measured = await heading.evaluate(element => {
    const card = element.closest('.drop-shadow-md');
    const right = card.getBoundingClientRect().right;
    const style = getComputedStyle(element);
    let scroller = card;
    while (scroller && !/auto|scroll/.test(getComputedStyle(scroller).overflowY)) {
      scroller = scroller.parentElement;
    }
    return {
      cut: element.scrollWidth > element.clientWidth,
      ellipsis: style.textOverflow,
      lines: Math.round(element.clientHeight / parseFloat(style.lineHeight)),
      past: [...card.querySelectorAll('h2, h4, p, div')]
        .filter(child => child.getBoundingClientRect().right > right)
        .map(child => child.textContent),
      cardPastScreen: right > window.innerWidth,
      sideways: scroller.scrollWidth - scroller.clientWidth,
    };
  });
  expect(measured).toEqual({
    cut: true,
    ellipsis: 'ellipsis',
    lines: 1,
    past: [],
    cardPastScreen: false,
    sideways: 0,
  });
};

for (const width of [360, 390]) {
  test.describe(`long names at ${width}px (T-200)`, () => {
    test.use({ viewport: { width, height: 844 } });

    test('a product', async ({ page }) => {
      await page.goto('/antojos');
      await expect(productCards(page).first()).toBeVisible();
      await page.route('**/api/products?*', async route => {
        const response = await route.fetch();
        const body = await response.json();
        body.products[0].name = LONG;
        body.products[0].category = ['Comida rápida', 'Panadería', 'Repostería', 'Bebidas'];
        await route.fulfill({ response, json: body });
      });
      await sortByNewest(page);

      const heading = page.getByRole('heading', { name: LONG });
      await expect(heading).toBeVisible();
      await expectToFit(page, heading);
      await page.screenshot({ path: `test-results/13-nombre-largo-producto-${width}.png` });
    });

    test('a seller', async ({ page }) => {
      await page.route('**/api/sellers?*', async route => {
        const response = await route.fetch();
        const body = await response.json();
        Object.assign(body.sellers[0], { businessName: LONG, slogan: LONG, description: LONG });
        await route.fulfill({ response, json: body });
      });
      await page.goto('/antojos/sellers/list');

      // The slogan is a heading too.
      const heading = page.getByRole('heading', { name: LONG, level: 2 });
      await expect(heading).toBeVisible();
      await expectToFit(page, heading);
      await page.screenshot({ path: `test-results/14-nombre-largo-vendedor-${width}.png` });
    });
  });
}
