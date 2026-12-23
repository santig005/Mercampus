import { expect, test } from '@playwright/test';

// T-217: a removed photo's file used to be deleted at once, so a seller who left
// without saving kept a product with a missing photo. /api/images is answered
// here: the suite must not touch ImageKit, which is shared.
const PRODUCTS = '/antojos/sellers/products/edit';
const KEPT = 'https://ik.imagekit.io/seed/t-217-kept.jpg';
const REMOVED = 'https://ik.imagekit.io/seed/t-217-removed.jpg';

test('a removed photo is deleted after the save, and never without one (T-217)', async ({
  page,
}) => {
  const sent = [];
  await page.route('**/api/images', route => {
    sent.push(['image', route.request().postDataJSON()]);
    return route.fulfill({ json: {} });
  });
  page.on('response', response => {
    if (response.request().method() === 'PUT' && response.url().includes('/api/products/')) {
      sent.push(['save', response.status()]);
    }
  });

  await page.goto(PRODUCTS);
  const name = `Producto e2e T-217 ${Date.now()}`;
  // From the page, which keeps the session's cookie fresh.
  const api = (method, path, body) =>
    page.evaluate(
      async ([url, options]) => (await fetch(url, options)).status,
      [
        `/api/products${path}`,
        { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) },
      ]
    );
  const status = await api('POST', '', {
    name,
    price: 1000,
    description: 'Creado por el e2e de T-217.',
    images: [KEPT, REMOVED],
    section: 'marketplace',
    category: ['Accesorios'],
    availability: false,
  });
  expect(status).toBe(201);

  await page.reload();
  await page.getByText(name).first().click();
  await expect(page).toHaveURL(/products\/edit\/[a-f\d]{24}/);
  const form = page.url();

  try {
    const photos = page.getByRole('button', { name: /^Quitar imagen/ });
    await expect(photos).toHaveCount(2);
    await photos.nth(1).click();
    await expect(photos).toHaveCount(1);

    // Leaving without saving.
    await page.goto(PRODUCTS);
    await page.goto(form);
    await expect(photos).toHaveCount(2);
    expect(sent).toEqual([]);

    await photos.nth(1).click();
    await page.getByRole('button', { name: 'Guardar Cambios' }).click();
    await expect(page).toHaveURL(new RegExp(`${PRODUCTS}$`));
    await expect.poll(() => sent).toEqual([
      ['save', 200],
      ['image', { url: REMOVED }],
    ]);

    await page.goto(form);
    await expect(photos).toHaveCount(1);
  } finally {
    await api('DELETE', `/${form.split('/').pop()}`);
  }
});
