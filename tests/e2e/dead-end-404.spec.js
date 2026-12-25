import { expect, test } from '@playwright/test';

// T-90 (audit findings F1 and F2). An id that does not exist used to paint the
// whole product chrome around nothing - "$ NaN" in the price bar and a live
// "Contactar por WhatsApp" button for a product that does not exist - while the
// seller profile spun forever with no error and no way out.
//
// Two shapes of bad id, and they fail in different places: a well-formed
// ObjectId that matches no document reaches Mongo, while a malformed one is
// rejected by the id check before that.
const MISSING_ID = '0123456789abcdef01234567';
const MALFORMED_ID = 'zzzzzz';

const badIds = [
  ['a well-formed id that matches nothing', MISSING_ID],
  ['a malformed id', MALFORMED_ID],
];

const wayOut = page => page.getByRole('link', { name: 'Ver los antojos' });

test.describe('dead ends 404 (T-90)', () => {
  for (const [label, id] of badIds) {
    test(`product: ${label}`, async ({ page }) => {
      await page.goto(`/antojos/${id}`);

      // The finding is the fake product, not the status line: a price bar
      // reading "$ NaN" and a WhatsApp button that would open a real chat.
      await expect(page.getByText('$ NaN')).toHaveCount(0);
      await expect(page.getByText(/whatsapp/i)).toHaveCount(0);
      await expect(wayOut(page)).toBeVisible();

      await page.screenshot({ path: 'test-results/14-not-found.png' });
    });

    test(`seller: ${label}`, async ({ page }) => {
      await page.goto(`/antojos/sellers/${id}`);

      // F2 was a spinner that never resolved.
      await expect(page.locator('.loading')).toHaveCount(0);
      await expect(wayOut(page)).toBeVisible();
    });

    test(`marketplace product: ${label}`, async ({ page }) => {
      await page.goto(`/marketplace/${id}`);

      await expect(wayOut(page)).toBeVisible();
    });
  }

  // T-91, T-164: these used to answer 200, a soft 404. The root layout's
  // <ClerkLoaded> kept the server from rendering the page or layout that calls
  // notFound(), so the server never knew. T-163 removed it.
  for (const path of [
    `/antojos/${MISSING_ID}`,
    `/antojos/sellers/${MISSING_ID}`,
    `/marketplace/${MISSING_ID}`,
    // T-31b: exists, but its seller is not approved. The API already hid it;
    // the page answered 200 with an empty product around it.
    `/antojos/${process.env.E2E_PENDING_PRODUCT_ID}`,
    '/foo',
  ]) {
    test(`${path} answers a real 404`, async ({ request }) => {
      expect((await request.get(path)).status()).toBe(404);
    });
  }

  test('a product that does exist still renders', async ({ page }) => {
    const response = await page.goto(`/antojos/${process.env.E2E_PRODUCT_ID}`);

    expect(response.status()).toBe(200);
    await expect(wayOut(page)).toHaveCount(0);
  });

  test('a seller that does exist still renders', async ({ page }) => {
    const response = await page.goto(
      `/antojos/sellers/${process.env.E2E_SELLER_ID}`
    );

    expect(response.status()).toBe(200);
    await expect(wayOut(page)).toHaveCount(0);
  });
});

// T-213: always white and in Spanish before. The first address has no page at all;
// the second is a page that calls notFound(), which Next answers with an empty
// document for the browser to fill in.
test.describe('the 404 page follows the visitor (T-213)', () => {
  const addresses = [
    ['/foo/bar', 'Esto ya no está aquí', 'Página no encontrada · Mercampus', '/antojos'],
    [`/antojos/${MISSING_ID}`, 'Esto ya no está aquí', 'Página no encontrada · Mercampus', '/antojos'],
    ['/en/foo', 'This is no longer here', 'Page not found · Mercampus', '/en/antojos'],
    [`/en/antojos/${MISSING_ID}`, 'This is no longer here', 'Page not found · Mercampus', '/en/antojos'],
    [`/en/antojos/sellers/${MISSING_ID}`, 'This is no longer here', 'Page not found · Mercampus', '/en/antojos'],
  ];

  for (const [path, heading, title, back] of addresses) {
    test(`${path}: status, language, title and way back`, async ({ page }) => {
      expect((await page.goto(path)).status()).toBe(404);
      await expect(page.getByRole('heading', { name: heading })).toBeVisible();
      await expect(page).toHaveTitle(title);
      await expect(page.locator('title')).toHaveCount(1);
      const lang = back === '/antojos' ? 'es' : 'en';
      await expect(page.getByRole('main')).toHaveAttribute('lang', lang);
      await expect(page.locator('html')).toHaveAttribute('lang', lang);
      await expect(page.getByRole('main').getByRole('link')).toHaveAttribute('href', back);
    });
  }

  for (const [saved, system] of [['dark', 'light'], [null, 'dark'], ['light', 'dark']]) {
    const theme = saved ?? system;

    test(`saved theme ${saved}, system ${system}: ${theme} from the first paint`, async ({ page }) => {
      await page.emulateMedia({ colorScheme: system });
      if (saved) await page.addInitScript(value => localStorage.setItem('theme', value), saved);

      let sendScripts;
      const held = new Promise(resolve => (sendScripts = resolve));
      await page.route(/_next\/static\/chunks\/.*\.js/, async route => {
        await held;
        await route.continue();
      });
      for (const path of ['/foo/bar', `/antojos/${MISSING_ID}`]) {
        await page.goto(path, { waitUntil: 'commit' });
        const html = page.locator('html');
        // No script of the page has arrived yet.
        await expect(html).toHaveAttribute('data-theme', theme);
        expect(await html.evaluate(node => getComputedStyle(node).colorScheme)).toMatch(
          theme === 'dark' ? /dark/ : /light|normal/
        );
      }
      sendScripts();
      await expect(wayOut(page)).toBeVisible();
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    });
  }
});
