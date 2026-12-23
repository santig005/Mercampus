import { expect, test } from '@playwright/test';

import { menuButton, openMenu } from './open-menu.js';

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
// CardLink's ring, and the carousel photo's, are on an ::after.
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
    const sellerButton = page
      .locator('#product_modal_stack')
      .getByRole('button', { name: /Arepas El Parche/ });
    await sellerButton.press('Enter');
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
    // T-204: it used to be the first control of the dialog.
    await expect(sellerButton).toBeFocused();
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

test.describe('header controls with the keyboard only (T-201)', () => {
  test('the first Tab stop is the menu button; Enter and Space open and close it', async ({
    page,
  }) => {
    await page.goto('/antojos');
    const button = menuButton(page);
    const firstLink = page.getByRole('link', { name: 'Antojitos', exact: true });
    // Its hydration, and that the closed menu's links are not reachable.
    await openMenu(page);
    await page.keyboard.press('Escape');
    await expect(button).toBeFocused();
    await expect(firstLink).toBeHidden();

    // Only the language switcher comes before it.
    await page.keyboard.press('Shift+Tab');
    await expect(page.locator(':focus')).toHaveAttribute('href', '/en/antojos');
    await page.keyboard.press('Tab');
    await expect(button).toBeFocused();
    expectVisibleRing(await outlineOf(button));

    for (const key of ['Enter', 'Space']) {
      await page.keyboard.press(key);
      await expect(button).toHaveAttribute('aria-expanded', 'true');
      await expect(firstLink).toBeFocused();

      await page.keyboard.press('Escape');
      await expect(button).toHaveAttribute('aria-expanded', 'false');
      await expect(button).toBeFocused();
      await expect(firstLink).toBeHidden();
    }
  });

  test('the university is chosen with the arrows and Enter; Escape leaves it alone', async ({
    page,
  }) => {
    await page.goto('/antojos');
    await openMenu(page);
    await page.keyboard.press('Escape');

    const control = page.getByRole('button', { name: /^Universidad:/ });
    const list = page.getByRole('listbox', { name: 'Universidad:' });
    await page.keyboard.press('Tab');
    await expect(control).toBeFocused();
    expectVisibleRing(await outlineOf(control));
    await expect(control).toContainText('Universidad EAFIT');

    await page.keyboard.press('Enter');
    await expect(list).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await shotAround(page, list, 'test-results/t-201-university-list.png');
    await page.keyboard.press('Escape');
    await expect(list).toBeHidden();
    await expect(control).toBeFocused();
    await expect(control).toContainText('Universidad EAFIT');

    await page.keyboard.press('Space');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(control).toBeFocused();
    await expect(control).toContainText('Universidad EIA');
    // The seed has no approved seller there: the listing follows the choice.
    await expect(page.getByText('Arepa de queso')).toHaveCount(0);

    // Tab goes on from the control even with the list open.
    await page.keyboard.press('Enter');
    await page.keyboard.press('Tab');
    await expect(list).toBeHidden();
    await expect(page.getByRole('button', { name: 'Información' })).toBeFocused();
  });
});

// T-204. daisyUI only fades a closed dialog, and its buttons still took Tab
// stops: focus went nowhere the eye could follow.
test.describe('dialogs with the keyboard only (T-204)', () => {
  // Every Tab stop until the page starts over, and whether a closed dialog holds it.
  const tabStops = async page => {
    const stops = [];
    for (let i = 0; i < 60; i += 1) {
      await page.keyboard.press('Tab');
      const stop = await page.evaluate(() => {
        const element = document.activeElement;
        if (!element || element === document.body) return null;
        const seen = element.hasAttribute('data-tab-seen');
        element.setAttribute('data-tab-seen', '');
        return {
          seen,
          name: element.getAttribute('aria-label') || element.textContent.trim(),
          closed: Boolean(element.closest('dialog:not([open]):not(.modal-open)')),
        };
      });
      if (stop?.seen) break;
      if (stop) stops.push(stop);
    }
    return stops;
  };

  for (const [name, path] of [
    ['product page', `/antojos/${PRODUCT_ID}`],
    ['seller page', `/antojos/sellers/${SELLER_ID}`],
  ]) {
    test(`${name}: Tab never stops inside a closed dialog`, async ({ page }) => {
      await page.goto(path);
      const report = page.getByRole('button', { name: 'Reportar' });
      await expect(report).toBeVisible();

      const stops = await tabStops(page);
      expect(stops.map(stop => stop.name)).toContain('Reportar');
      expect(stops.filter(stop => stop.closed)).toEqual([]);
    });
  }

  test('the report and share dialogs take the focus and give it back', async ({ page }) => {
    await page.goto(`/antojos/${PRODUCT_ID}`);
    for (const [opener, inside] of [
      ['Reportar', dialog => dialog.getByLabel('Motivo')],
      ['Recomendar a un amigo', dialog => dialog.getByRole('button', { name: /WhatsApp/ })],
    ]) {
      const button = page.locator('#product_modal').getByRole('button', { name: opener });
      await button.press('Enter');
      await expect(inside(openDialog(page))).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(openDialog(page)).toHaveCount(0);
      await expect(button).toBeFocused();
    }
  });

  test('the photo opens enlarged with Enter, shows its ring and gets the focus back', async ({
    page,
  }) => {
    await page.goto(`/antojos/${PRODUCT_ID}`);
    const photo = page
      .locator('#product_modal')
      .getByRole('button', { name: 'Ampliar foto 1' });
    await page.getByRole('button', { name: 'Volver' }).focus();
    await page.keyboard.press('Tab');
    await expect(photo).toBeFocused();
    expectVisibleRing(await cardRing(photo));
    await shotAround(page, photo, 'test-results/t-204-photo-ring.png');

    await page.keyboard.press('Enter');
    // Inside, not on a given control: the browser starts on the box when it
    // scrolls, as with these photos, which do not load here.
    await expect(openDialog(page).getByRole('button', { name: 'Cerrar foto' })).toBeVisible();
    await expect(openDialog(page).locator(':focus')).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(openDialog(page)).toHaveCount(0);
    await expect(photo).toBeFocused();
  });
});

// T-204 (R14): the contact bar is fixed over the end of the page, which needs
// that much room below its last row.
test.describe('the schedule clears the contact bar (T-204)', () => {
  for (const width of [360, 390]) {
    for (const [name, path, dialog] of [
      ['product page', `/antojos/${PRODUCT_ID}`, '#product_modal'],
      ['seller page', `/antojos/sellers/${SELLER_ID}`, '#seller_page'],
      ['product dialog', `/antojos?producto=${PRODUCT_ID}`, '#product_modal_stack'],
      ['seller dialog', `/antojos?vendedor=${SELLER_ID}`, '#seller_modal_stack'],
    ]) {
      test(`${name} at ${width}px`, async ({ page }) => {
        await page.setViewportSize({ width, height: 740 });
        await page.goto(path);
        const row = page.locator(`${dialog} tbody tr`).last();
        const bar = page.locator(`${dialog} > .fixed`);
        await expect(row).toBeVisible();
        await expect
          .poll(async () => {
            await page
              .locator(`${dialog} > .modal-box`)
              .evaluate(box => box.scrollTo({ top: box.scrollHeight, behavior: 'instant' }));
            const { y, height } = await row.boundingBox();
            return (await bar.boundingBox()).y - (y + height);
          })
          .toBeGreaterThanOrEqual(0);
      });
    }
  }
});

test('Back and Forward change the search and its category, and push nothing (T-204)', async ({
  page,
}) => {
  await page.goto('/antojos');
  const box = page.getByPlaceholder('Busca tu antojo más deseado');
  const chosen = name => page.getByRole('button', { name, exact: true, pressed: true });
  await expect(chosen('Todos')).toBeVisible();

  await page.getByRole('button', { name: 'Frutas', exact: true }).press('Enter');
  await expect(page).toHaveURL(/category=Frutas$/);
  await expect(chosen('Frutas')).toBeVisible();
  await box.focus();
  await page.keyboard.type('mango');
  await expect(page).toHaveURL(/product=mango/);

  await page.goBack();
  await expect(box).toHaveValue('');
  await page.goBack();
  await expect(page).toHaveURL(/\/antojos$/);
  await expect(chosen('Todos')).toBeVisible();
  // Longer than the box waits before it searches. A push would also have
  // thrown away the entries Forward goes to.
  await page.waitForTimeout(1200);
  await expect(page).toHaveURL(/\/antojos$/);

  await page.goForward();
  await page.goForward();
  await expect(page).toHaveURL(/product=mango/);
  await expect(box).toHaveValue('mango');
  await expect(chosen('Frutas')).toBeVisible();
});
