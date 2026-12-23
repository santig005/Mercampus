import { expect, test } from '@playwright/test';

// T-73. The switcher lives in the side menu (SideBar), behind the hamburger
// button - there is no direct route to it.
const openSidebar = async page => {
  await page.locator('label[for="my-dibujador"]').first().click();
};

const themeToggle = page => page.getByLabel('Alternar modo oscuro');

// WCAG contrast between an element's text and the first opaque background
// behind it, both resolved to sRGB by a canvas (daisyUI's tokens compute to
// oklch, which cannot be compared as strings).
const contrastOf = locator =>
  locator.evaluate(element => {
    const context = document.createElement('canvas').getContext('2d', {
      willReadFrequently: true,
    });
    const toRgba = color => {
      context.clearRect(0, 0, 1, 1);
      context.fillStyle = color;
      context.fillRect(0, 0, 1, 1);
      return context.getImageData(0, 0, 1, 1).data;
    };
    const luminance = rgba => {
      const [r, g, b] = [...rgba].slice(0, 3).map(channel => {
        const value = channel / 255;
        return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };

    let background = [255, 255, 255, 255];
    for (let node = element; node; node = node.parentElement) {
      const rgba = toRgba(getComputedStyle(node).backgroundColor);
      if (rgba[3] === 255) {
        background = rgba;
        break;
      }
    }
    const [light, dark] = [
      luminance(toRgba(getComputedStyle(element).color)),
      luminance(background),
    ].sort((a, b) => b - a);
    return (light + 0.05) / (dark + 0.05);
  });

// T-179. Playwright emulates a light OS unless told otherwise, which is why
// nothing here caught it: a first visit from an OS-dark device got daisyUI's
// dark palette without any of the `dark:` classes. The page title measured
// 1.16:1 against its background in production.
test.describe('first visit from an OS-dark device (T-179)', () => {
  test.use({ colorScheme: 'dark' });

  for (const path of ['/', '/antojos', '/marketplace']) {
    test(`${path} renders fully dark, with a readable title`, async ({ page }) => {
      await page.goto(path);
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

      const title = page.getByRole('heading').first();
      await expect(title).toBeVisible();
      // The landing fades its heading in. Computed color ignores opacity, so
      // wait for the fade itself before measuring and taking the screenshot.
      await expect(title).toHaveCSS('opacity', '1');
      expect(await contrastOf(title)).toBeGreaterThan(4.5);

      const name = path === '/' ? 'landing' : path.slice(1);
      await page.screenshot({ path: `test-results/t-179-os-dark-${name}.png` });
    });
  }

  test('the loading screen is dark too, not a white flash', async ({ page }) => {
    // Without Clerk's script the app stays on <ClerkLoading>, which is what
    // every visitor sees first.
    await page.route(/clerk-js|clerk\.browser/, route => route.abort());
    await page.goto('/antojos');

    const spinner = page.locator('.loading-infinity').first();
    await expect(spinner).toBeVisible();
    // Brightest RGB channel of the loading screen's background.
    expect(
      await spinner.evaluate(element => {
        const context = document.createElement('canvas').getContext('2d');
        context.fillStyle = getComputedStyle(element.closest('.fixed')).backgroundColor;
        context.fillRect(0, 0, 1, 1);
        return Math.max(...[...context.getImageData(0, 0, 1, 1).data].slice(0, 3));
      })
    ).toBeLessThan(64);
  });

  test('following the OS is not saved as if the visitor had chosen it', async ({ page }) => {
    await page.goto('/antojos');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    expect(await page.evaluate(() => window.localStorage.getItem('theme'))).toBeNull();
  });

  test('a saved light choice wins over the OS', async ({ page }) => {
    await page.addInitScript(() => window.localStorage.setItem('theme', 'light'));
    await page.goto('/antojos');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect
      .poll(() => contrastOf(page.getByRole('heading').first()))
      .toBeGreaterThan(4.5);
  });

  test('the switcher starts on dark and one click goes to light', async ({ page }) => {
    await page.goto('/antojos');
    await openSidebar(page);
    await expect(themeToggle(page)).toBeChecked();
    await themeToggle(page).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  });

  test('blocked localStorage still follows the OS', async ({ page }) => {
    await page.addInitScript(() => {
      const { getItem } = Storage.prototype;
      Storage.prototype.getItem = function (key) {
        if (key === 'theme') throw new DOMException('blocked', 'SecurityError');
        return getItem.call(this, key);
      };
    });
    await page.goto('/antojos');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  });
});

test.describe('dark mode (T-73)', () => {
  test('the switcher changes data-theme and saves it to localStorage', async ({ page }) => {
    await page.goto('/antojos');

    await expect(page.locator('html')).not.toHaveAttribute('data-theme', 'dark');

    await openSidebar(page);
    await expect(themeToggle(page)).toBeVisible();
    await themeToggle(page).click();

    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect
      .poll(() => page.evaluate(() => window.localStorage.getItem('theme')))
      .toBe('dark');

    await page.screenshot({ path: 'test-results/08-modo-oscuro.png', fullPage: true });
  });

  test('the theme persists across reloads without a flash (anti-FOUC script)', async ({ page }) => {
    await page.goto('/antojos');
    await openSidebar(page);
    await themeToggle(page).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

    // addInitScript runs before any of the page's own scripts, so this observes
    // what a real visitor sees: the attribute set by layout.jsx's anti-FOUC
    // script, before React hydrates.
    await page.addInitScript(() => {
      window.__themeAtDOMContentLoaded = null;
      document.addEventListener('DOMContentLoaded', () => {
        window.__themeAtDOMContentLoaded =
          document.documentElement.getAttribute('data-theme');
      });
    });
    await page.reload();

    await expect
      .poll(() => page.evaluate(() => window.__themeAtDOMContentLoaded))
      .toBe('dark');
  });

  test('a second click goes back to light mode', async ({ page }) => {
    await page.goto('/antojos');
    await openSidebar(page);
    await themeToggle(page).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

    await themeToggle(page).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await expect
      .poll(() => page.evaluate(() => window.localStorage.getItem('theme')))
      .toBe('light');
  });
});
