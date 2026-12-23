import { expect, test } from '@playwright/test';

// T-163: the root layout used to hold every page inside <ClerkLoaded>, which
// renders nothing on the server, so the HTML of every URL was a loading
// screen. These read the raw response, with no browser, the way a crawler or a
// link preview does.

const htmlOf = async (request, path, options) => {
  const response = await request.get(path, options);
  expect(response.status()).toBe(200);
  // React's payload repeats the page's text inside <script>; only markup counts.
  return (await response.text()).replace(/<script[\s\S]*?<\/script>/g, '');
};

test.describe('the server sends the page, not a loading screen (T-163)', () => {
  for (const [path, heading] of [
    ['/', 'Mercampus'],
    ['/en', 'Mercampus'],
    ['/antojos', 'Calma tus antojos'],
    ['/marketplace', 'Explora el marketplace'],
  ]) {
    test(`${path} has its <h1> in the HTML, visible`, async ({ request }) => {
      const html = await htmlOf(request, path);
      const headings = [...html.matchAll(/<h1([^>]*)>([\s\S]*?)<\/h1>/g)];

      expect(headings).toHaveLength(1);
      expect(headings[0][2].replace(/<[^>]*>/g, '')).toBe(heading);
      // An entrance animation would ship it as opacity:0.
      expect(headings[0][1]).not.toContain('opacity');
    });
  }

  for (const [path, claim] of [
    ['/antojos', 'Todavía no hay productos'],
    ['/marketplace', 'Todavía no hay productos'],
    ['/antojos/sellers/list', 'Todavía no hay vendedores'],
  ]) {
    test(`${path} does not claim to be empty before anything loaded`, async ({ request }) => {
      expect(await htmlOf(request, path)).not.toContain(claim);
    });
  }

  for (const path of ['/auth/login', '/auth/register']) {
    test(`${path}: heading yes, password field no`, async ({ request }) => {
      const html = await htmlOf(request, path);
      expect(html).toContain('<h2');
      // Submitted before React runs, that form would put the password in the
      // URL (a native GET).
      expect(html).not.toContain('type="password"');
    });
  }
});

test('a page works when Clerk\'s script never arrives (T-163)', async ({ page }) => {
  await page.route(/clerk-js|clerk\.browser/, route => route.abort());
  await page.goto('/antojos');

  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByText('Arepa de queso').first()).toBeVisible();
});

test('hydration finds the HTML it expects, with saved preferences (T-163)', async ({ page }) => {
  await page.context().clearCookies(); // T-219: see tests/visitor-state.js
  // The server cannot see these. If the first browser render used them, React
  // would throw the server's HTML away (errors 418, 423 and 425).
  await page.addInitScript(() => {
    window.localStorage.setItem('selectedUniversity', JSON.stringify('Universidad EIA'));
    window.localStorage.setItem('category_antojos', JSON.stringify('Dulces'));
  });
  const errors = [];
  page.on('console', message => message.type() === 'error' && errors.push(message.text()));
  page.on('pageerror', error => errors.push(error.message));

  await page.goto('/antojos');

  // And both are applied.
  await expect(page.getByRole('button', { name: 'Universidad EIA' })).toBeVisible();
  await expect(page).toHaveURL(/category=Dulces/);
  await expect(page.getByRole('button', { name: 'Dulces' })).toHaveClass(/category-active/);
  expect(errors.filter(text => /hydrat|Minified React error/i.test(text))).toEqual([]);
});

// The selector's button, not the closed list of campuses.
const campusInHtml = html => html.match(/<span class="truncate mr-2">([^<]*)<\/span>/)?.[1];

test.describe('the first page of products is in the HTML (T-31)', () => {
  for (const [path, product, title] of [
    ['/antojos', 'Arepa de queso', 'Antojos · Mercampus'],
    ['/marketplace', 'Termo Mercampus', 'Marketplace · Mercampus'],
    ['/en/marketplace', 'Termo Mercampus', 'Marketplace · Mercampus'],
  ]) {
    test(`${path} lists its products and has its own title`, async ({ request }) => {
      const html = await htmlOf(request, path);
      expect(html).toContain(product);
      expect(html).toContain(`<title>${title}</title>`);
    });
  }

  test('a filter in the URL is already applied', async ({ request }) => {
    const html = await htmlOf(request, '/antojos?product=mango');
    expect(html).toContain('Jugo de mango');
    expect(html).not.toContain('Arepa de queso');
  });

  test('the campus in the cookie is the one listed and selected', async ({ request }) => {
    const withCampus = campus =>
      htmlOf(request, '/antojos', {
        headers: { cookie: `selectedUniversity=${encodeURIComponent(campus)}` },
      });

    const eafit = await withCampus('Universidad EAFIT');
    expect(eafit).toContain('Arepa de queso');
    expect(campusInHtml(eafit)).toBe('Universidad EAFIT');

    // The seed has no approved seller there.
    const eia = await withCampus('Universidad EIA');
    expect(eia).not.toContain('Arepa de queso');
    expect(eia).toContain('Todavía no hay productos en la Universidad EIA');
    expect(campusInHtml(eia)).toBe('Universidad EIA');
  });
});

test('the browser does not ask for the products the server sent (T-31)', async ({ page }) => {
  // T-215: at this size the second page needs the scroll. On a laptop the first
  // one fits in three columns, and the next is asked for at once.
  await page.setViewportSize({ width: 390, height: 844 });
  const listingRequests = [];
  page.on('request', request => {
    if (new URL(request.url()).pathname === '/api/products') listingRequests.push(request.url());
  });
  const errors = [];
  page.on('console', message => message.type() === 'error' && errors.push(message.text()));
  page.on('pageerror', error => errors.push(error.message));

  await page.goto('/antojos');
  await page.waitForLoadState('networkidle');
  await expect(page.getByText('Arepa de queso').first()).toBeVisible();

  // A filter's page comes with its navigation, and so does the way back.
  await page.getByRole('button', { name: 'Frituras' }).click();
  await expect(page.getByText('Arepa de queso')).toHaveCount(0);
  await expect(page.getByText('Buñuelo').first()).toBeVisible();
  await page.getByRole('button', { name: 'Todos' }).click();
  await expect(page.getByText('Arepa de queso').first()).toBeVisible();

  expect(listingRequests).toEqual([]);
  expect(errors.filter(text => /hydrat|Minified React error/i.test(text))).toEqual([]);
});

test('a campus saved before the cookie existed is kept, and reaches the server (T-31)', async ({
  page,
}) => {
  await page.context().clearCookies(); // T-219: see tests/visitor-state.js
  await page.addInitScript(() => {
    window.localStorage.setItem('selectedUniversity', JSON.stringify('Universidad EIA'));
  });

  await page.goto('/antojos');
  await expect(page.getByRole('button', { name: 'Universidad EIA' })).toBeVisible();
  await expect(page.getByText('Arepa de queso')).toHaveCount(0);

  const html = await (await page.reload()).text();
  expect(campusInHtml(html)).toBe('Universidad EIA');

  // Choosing another one is what the next visit gets.
  await page.getByRole('button', { name: 'Universidad EIA' }).click();
  await page.getByRole('option', { name: 'Universidad EAFIT' }).click();
  await expect(page.getByText('Arepa de queso').first()).toBeVisible();
  const cookies = await page.context().cookies();
  expect(decodeURIComponent(cookies.find(c => c.name === 'selectedUniversity').value)).toBe(
    'Universidad EAFIT'
  );
});

const PRODUCT_ID = process.env.E2E_PRODUCT_ID; // 'Arepa de queso'
const MARKETPLACE_PRODUCT_ID = process.env.E2E_MARKETPLACE_PRODUCT_ID; // 'Termo Mercampus'
const SELLER_ID = process.env.E2E_SELLER_ID; // 'Arepas El Parche'

// Everything a buyer opens from a shared link, and what each must show.
const DETAIL_PAGES = [
  {
    path: `/antojos/${PRODUCT_ID}`,
    heading: 'Arepa de queso',
    texts: ['Arepa de maíz con queso costeño derretido.', 'Arepas El Parche', 'Lunes', '08:00'],
    price: /\$\s6\.000/,
  },
  {
    path: `/marketplace/${MARKETPLACE_PRODUCT_ID}`,
    heading: 'Termo Mercampus',
    texts: ['Termo de acero de 500 ml', 'Arepas El Parche', 'Lunes', '08:00'],
    price: /\$\s45\.000/,
  },
  {
    path: `/en/antojos/${PRODUCT_ID}`,
    heading: 'Arepa de queso',
    texts: ['Arepa de maíz con queso costeño derretido.', 'Monday'],
    price: /\$\s6\.000/,
  },
  {
    path: `/antojos/sellers/${SELLER_ID}`,
    heading: 'Arepas El Parche',
    // The seller's own text, schedule and products.
    texts: ['Arepas y fritos recién hechos', 'Lunes', '08:00', 'Arepa de queso', 'Termo Mercampus'],
    price: /\$\s45\.000/,
  },
];

test.describe('a shared product or seller is in the HTML (T-31b)', () => {
  for (const { path, heading, texts, price } of DETAIL_PAGES) {
    test(`${path}: name as <h1>, price, description and schedule`, async ({ request }) => {
      const html = await htmlOf(request, path);
      const headings = [...html.matchAll(/<h1[^>]*>([\s\S]*?)<\/h1>/g)].map(match => match[1]);

      expect(headings).toEqual([heading]);
      for (const text of texts) expect(html).toContain(text);
      expect(html).toMatch(price);
      expect(html).not.toContain('loading-infinity');
    });

    test(`${path}: no private field travels with the page`, async ({ request }) => {
      // The whole response this time: props live inside <script>.
      const html = await (await request.get(path)).text();
      const hasKey = key => new RegExp(`\\\\?"${key}\\\\?":`).test(html);

      // Proves hasKey() can see the props at all.
      expect(hasKey('phoneNumber')).toBe(true);
      for (const key of ['approved', 'paused', 'availabilityOverrideUntil', 'closedUntil', 'createdAt', 'updatedAt', 'stock', '__v']) {
        expect(hasKey(key), key).toBe(false);
      }
      expect(process.env.E2E_OWNER_ID, 'set by scripts/e2e.mjs').toBeTruthy();
      expect(html).not.toContain(process.env.E2E_OWNER_ID);
    });

    test(`${path}: the browser neither asks again nor complains`, async ({ page }) => {
      const asked = [];
      page.on('request', request => {
        const { pathname } = new URL(request.url());
        if (/^\/api\/(products|sellers)\b/.test(pathname)) asked.push(pathname);
      });
      const errors = [];
      page.on('console', message => message.type() === 'error' && errors.push(message.text()));
      page.on('pageerror', error => errors.push(error.message));

      await page.goto(path);
      await page.waitForLoadState('networkidle');
      await expect(page.getByRole('heading', { level: 1, name: heading })).toBeVisible();

      expect(asked).toEqual([]);
      expect(errors.filter(text => /hydrat|Minified React error/i.test(text))).toEqual([]);
    });
  }
});
