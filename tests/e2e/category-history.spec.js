import { expect, test } from '@playwright/test';

// T-200 (R15): the lit category is the one in the address. It used to be read
// from it once, so Back changed the list and left the old category lit.
const chip = (page, name) => page.getByRole('button', { name, exact: true });
const expectLit = async (page, name) => {
  await expect(chip(page, name)).toHaveClass(/category-active/);
  await expect(page.locator('.category-active')).toHaveCount(1);
};

test('Back and Forward light the category of the list on screen', async ({ page }) => {
  await page.goto('/antojos');
  await expectLit(page, 'Todos');

  await chip(page, 'Frituras').click();
  await expect(page).toHaveURL(/category=Frituras/);
  await expectLit(page, 'Frituras');
  await expect(page.getByText('Arepa de queso')).toHaveCount(0);

  await chip(page, 'Frutas').click();
  await expect(page).toHaveURL(/category=Frutas/);
  await expectLit(page, 'Frutas');

  await page.goBack();
  await expect(page).toHaveURL(/category=Frituras/);
  await expectLit(page, 'Frituras');
  await expect(page.getByText('Buñuelo').first()).toBeVisible();

  await page.goBack();
  await expect(page).not.toHaveURL(/category=/);
  await expectLit(page, 'Todos');
  await expect(page.getByText('Arepa de queso').first()).toBeVisible();

  await page.goForward();
  await expectLit(page, 'Frituras');
});

test('the chosen category lights up before the server answers', async ({ page }) => {
  await page.goto('/antojos');
  await expect(page.getByText('Arepa de queso').first()).toBeVisible();
  let answer;
  const held = new Promise(resolve => (answer = resolve));
  await page.route(
    url => url.searchParams.get('category') === 'Frutas',
    async route => {
      await held;
      await route.continue();
    }
  );

  await chip(page, 'Frutas').click();
  await expectLit(page, 'Frutas');
  await expect(page).not.toHaveURL(/category=/);

  answer();
  await expect(page).toHaveURL(/category=Frutas/);
  await expectLit(page, 'Frutas');
});

// SearchBox used to push the address again after every category click.
test('a category click is one navigation, and keeps the search', async ({ page }) => {
  await page.goto('/antojos?product=mango');
  await page.waitForLoadState('networkidle');
  // Next asks the server for each address it navigates to.
  const navigations = [];
  page.on('request', request => {
    const url = new URL(request.url());
    if (request.headers().rsc && url.searchParams.get('category') === 'Frutas') {
      navigations.push(url.search);
    }
  });

  await chip(page, 'Frutas').click();
  await expect(page).toHaveURL(/product=mango&category=Frutas/);
  await expect(page.getByText('Jugo de mango').first()).toBeVisible();
  await page.waitForLoadState('networkidle');
  expect(navigations).toHaveLength(1);
});
