import { expect, test } from '@playwright/test';

// T-163: the root layout used to hold every page inside <ClerkLoaded>, which
// renders nothing on the server, so the HTML of every URL was a loading
// screen. These read the raw response, with no browser, the way a crawler or a
// link preview does.

const htmlOf = async (request, path) => {
  const response = await request.get(path);
  expect(response.status()).toBe(200);
  // React's payload repeats the page's text inside <script>; only markup counts.
  return (await response.text()).replace(/<script[\s\S]*?<\/script>/g, '');
};

test.describe('the server sends the page, not a loading screen (T-163)', () => {
  for (const [path, heading] of [
    ['/', 'Mercampus'],
    ['/en', 'Mercampus'],
    ['/antojos', 'Calma tus antojos'],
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
    ['/antojos', 'No se encontraron productos'],
    ['/marketplace', 'No se encontraron productos'],
    ['/antojos/sellers/list', 'No hay vendedores'],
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
