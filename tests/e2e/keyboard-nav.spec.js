import { expect, test } from '@playwright/test';

// T-61. Lighthouse audits the DOM statically (aria, contrast, labels) but
// doesn't simulate a real user tabbing through a page. These tests do, on
// the site's two public forms.

test.describe('keyboard navigation', () => {
  test('pqrs: tab visits checkbox, email, type, description, support and submit in order', async ({
    page,
  }) => {
    await page.goto('/antojos/pqrs');

    const anonymous = page.locator('form').getByRole('checkbox');
    const email = page.getByPlaceholder('Ingresa tu correo electrónico');
    const type = page.getByRole('combobox');
    const description = page.getByPlaceholder('Escribe los detalles de tu solicitud');
    const support = page.getByRole('link', { name: /hablar con soporte/i });
    const submit = page.getByRole('button', { name: 'Enviar' });

    await anonymous.focus();
    await expect(anonymous).toBeFocused();

    await page.keyboard.press('Tab');
    await expect(email).toBeFocused();

    await page.keyboard.press('Tab');
    await expect(type).toBeFocused();

    await page.keyboard.press('Tab');
    await expect(description).toBeFocused();

    await page.keyboard.press('Tab');
    await expect(support).toBeFocused();

    await page.keyboard.press('Tab');
    await expect(submit).toBeFocused();
  });

  test('pqrs: spacebar checks "Anónimo" and hides the email field', async ({ page }) => {
    await page.goto('/antojos/pqrs');

    const anonymous = page.locator('form').getByRole('checkbox');
    const email = page.getByPlaceholder('Ingresa tu correo electrónico');

    await expect(email).toBeVisible();

    await anonymous.focus();
    await page.keyboard.press('Space');

    await expect(email).toBeHidden();
  });

  test('login: tab reaches email, password, and submit only enables with both', async ({
    page,
  }) => {
    await page.goto('/auth/login');

    const email = page.getByPlaceholder('johndoe@gmail.com');
    const password = page.getByPlaceholder('********');
    const submit = page.getByRole('button', { name: 'Iniciar Sesión' });

    // Disabled while the fields are empty: it shouldn't enter tab order
    // until there's something to submit.
    await expect(submit).toBeDisabled();

    await email.focus();
    await page.keyboard.type('ana@example.test');

    await page.keyboard.press('Tab');
    await expect(password).toBeFocused();
    await page.keyboard.type('unaClaveSegura123');

    await page.keyboard.press('Tab');
    await expect(submit).toBeFocused();
    await expect(submit).toBeEnabled();
  });
});

// T-86 (audit finding F5). Tab order was already covered above, but a focused
// control computed to `outline: solid 2px rgba(0, 0, 0, 0)` - the ring existed
// and was fully transparent, so keyboard users could not see where they were.
// These read the ring off the focused element instead of trusting the CSS.
const outlineOf = locator =>
  locator.evaluate(element => {
    const style = getComputedStyle(element);
    return {
      style: style.outlineStyle,
      width: style.outlineWidth,
      color: style.outlineColor,
    };
  });

// Evidence for the PR: the ring is the point, so it has to be seen and not
// only measured. Element-only shots clip it - the outline is drawn 2px OUTSIDE
// the element's box - so these clip a padded region around it instead.
const shotAround = async (page, locator, path) => {
  const box = await locator.boundingBox();
  const pad = 14;
  await page.screenshot({
    path,
    clip: {
      x: Math.max(0, box.x - pad),
      y: Math.max(0, box.y - pad),
      width: box.width + pad * 2,
      height: box.height + pad * 2,
    },
  });
};

// An `rgba(..., 0)` outline is the exact regression this guards against, and a
// hairline one is not an indicator either.
const expectVisibleRing = outline => {
  expect(outline.style).not.toBe('none');
  expect(parseFloat(outline.width)).toBeGreaterThanOrEqual(2);
  expect(outline.color).not.toMatch(/rgba\([^)]*,\s*0\s*\)/);
};

test.describe('focus ring (T-86)', () => {
  test('pqrs: the primary submit button shows a ring once tabbed to', async ({ page }) => {
    await page.goto('/antojos/pqrs');

    const submit = page.getByRole('button', { name: 'Enviar' });

    // Tab from the field just before it, so focus arrives by keyboard and the
    // browser applies :focus-visible the way it would for a real visitor.
    await page.getByRole('link', { name: /hablar con soporte/i }).focus();
    await page.keyboard.press('Tab');
    await expect(submit).toBeFocused();

    expectVisibleRing(await outlineOf(submit));

    await shotAround(page, submit, 'test-results/09-focus-ring-boton.png');
  });

  test('login: the email field shows a ring once tabbed to', async ({ page }) => {
    await page.goto('/auth/login');

    const email = page.getByPlaceholder('johndoe@gmail.com');
    const password = page.getByPlaceholder('********');

    await email.focus();
    await page.keyboard.press('Tab');
    await expect(password).toBeFocused();

    expectVisibleRing(await outlineOf(password));

    await shotAround(page, password, 'test-results/10-focus-ring-campo.png');
  });

  test('the ring follows the theme into dark mode', async ({ page }) => {
    // T-73's switcher writes localStorage.theme; setting it before the first
    // paint is how the audit forced dark, and it is what the anti-FOUC script
    // in layout.jsx reads.
    await page.addInitScript(() => window.localStorage.setItem('theme', 'dark'));
    await page.goto('/auth/login');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

    const email = page.getByPlaceholder('johndoe@gmail.com');
    const password = page.getByPlaceholder('********');

    await email.focus();
    await page.keyboard.press('Tab');
    await expect(password).toBeFocused();

    const outline = await outlineOf(password);
    expectVisibleRing(outline);

    await shotAround(page, password, 'test-results/11-focus-ring-dark.png');
  });
});

// T-200 (R10). Cards were <div onClick>: Tab went past every one of them, and
// closing a dialog left the focus on <body>.
const PRODUCT_ID = process.env.E2E_PRODUCT_ID;
const SELLER_ID = process.env.E2E_SELLER_ID;
const openDialog = page => page.locator('dialog[open]');
// CardLink's ring is on the ::after that covers the card.
const cardRing = link =>
  link.evaluate(element => {
    const style = getComputedStyle(element, '::after');
    return { style: style.outlineStyle, width: style.outlineWidth, color: style.outlineColor };
  });

test.describe('cards in a list (T-200)', () => {
  test('a product: Tab reaches it, Enter opens it, Escape and the button return to it', async ({
    page,
  }) => {
    await page.goto('/antojos');
    const card = page.getByRole('link', { name: 'Arepa de queso', exact: true });
    await expect(card).toHaveAttribute('href', `/antojos/${PRODUCT_ID}`);

    // The first card in the order, right after the sort control.
    await page.getByLabel('Ordenar productos').focus();
    await page.keyboard.press('Tab');
    const first = page.locator('a:focus');
    await expect(first).toHaveAttribute('href', /^\/antojos\/[0-9a-f]{24}$/);
    expectVisibleRing(await cardRing(first));
    await shotAround(page, first, 'test-results/12-focus-ring-tarjeta.png');

    await card.focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(new RegExp(`/antojos\\?producto=${PRODUCT_ID}$`));
    await expect(openDialog(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(openDialog(page)).toHaveCount(0);
    await expect(card).toBeFocused();

    await page.keyboard.press('Enter');
    await openDialog(page).locator('button[aria-label="Cerrar"]').first().press('Enter');
    await expect(openDialog(page)).toHaveCount(0);
    await expect(card).toBeFocused();
  });

  test('a seller: the same', async ({ page }) => {
    await page.goto('/antojos/sellers/list');
    const card = page.getByRole('link', { name: 'Arepas El Parche', exact: true });
    await expect(card).toHaveAttribute('href', `/antojos/sellers/${SELLER_ID}`);

    await card.focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(new RegExp(`[?&]vendedor=${SELLER_ID}$`));
    await expect(openDialog(page)).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(openDialog(page)).toHaveCount(0);
    await expect(card).toBeFocused();
  });

  test('product -> seller -> product: each step back returns to the card', async ({ page }) => {
    await page.goto('/antojos');
    const card = page.getByRole('link', { name: 'Arepa de queso', exact: true });
    await card.focus();
    await page.keyboard.press('Enter');
    await openDialog(page).getByRole('button', { name: /Arepas El Parche/ }).press('Enter');
    const inSeller = page
      .locator('#seller_modal_stack')
      .getByRole('link', { name: 'Buñuelo', exact: true });
    await inSeller.press('Enter');
    await expect(page.locator('#product_modal_stack')).toHaveAttribute('open', '');

    await page.keyboard.press('Escape');
    await expect(page.locator('#seller_modal_stack')).toHaveAttribute('open', '');
    await expect(inSeller).toBeFocused();

    await page.keyboard.press('Escape');
    await expect(page.locator('#product_modal_stack')).toHaveAttribute('open', '');
    await page.keyboard.press('Escape');
    await expect(openDialog(page)).toHaveCount(0);
    await expect(card).toBeFocused();
  });

  test('a new tab gets the real page', async ({ page, context }) => {
    await page.goto('/antojos');
    const newTab = context.waitForEvent('page');
    await page
      .getByRole('link', { name: 'Arepa de queso', exact: true })
      .click({ modifiers: ['ControlOrMeta'] });

    // It is about:blank until it loads.
    await expect(await newTab).toHaveURL(new RegExp(`/antojos/${PRODUCT_ID}$`));
    await expect(openDialog(page)).toHaveCount(0);
    await expect(page).toHaveURL(/\/antojos$/);
  });
});
