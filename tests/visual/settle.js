import { existsSync } from 'node:fs';
import { basename, join } from 'node:path';
import { expect } from '@playwright/test';

// __dirname: Playwright loads these files as CommonJS.
const imagePath = name => join(__dirname, 'images', `${name}.svg`);

// The seed's photos (https://ik.imagekit.io/seed/<name>.jpg) do not exist, and
// the default seller logo is a real file on the internet. Both are answered with
// local drawings. Anything else on ImageKit is refused, and then reported by
// name when `settle` waits for the images.
export async function serveLocalImages(page) {
  await page.route('https://ik.imagekit.io/**', route => {
    const { pathname } = new URL(route.request().url());
    const path = pathname.includes('/sellerlogos/')
      ? imagePath('seller-logo')
      : imagePath(basename(pathname, '.jpg'));

    return existsSync(path)
      ? route.fulfill({ path, contentType: 'image/svg+xml' })
      : route.abort();
  });
}

// framer-motion does not follow `prefers-reduced-motion` here, and its
// `whileInView` sections stay at opacity 0 until they are scrolled to. Visits
// each one, waits for its fade to end, and goes back to the top.
export async function revealOnScroll(page) {
  const animated = page.locator('[style*="opacity"]');
  await expect(animated).not.toHaveCount(0);

  for (const element of await animated.all()) {
    await element.evaluate(node =>
      node.scrollIntoView({ block: 'center', behavior: 'instant' })
    );
    await expect(element).toHaveCSS('opacity', '1');
  }
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
}

// Call it after asserting the page's own content is visible: on its own, "no
// spinner" is also true before the first spinner appears. Every wait is about
// the finished page, so none depends on a loading screen having existed (T-163).
export async function settle(page) {
  // Signed-in and signed-out parts may still swap until Clerk is ready.
  await page.waitForFunction(() => window.Clerk?.loaded === true);
  await expect(page.locator('.loading').filter({ visible: true })).toHaveCount(0);

  // Returns what is still pending, so a timeout names the culprit.
  await expect
    .poll(() =>
      page.evaluate(async () => {
        const pending = [];

        await document.fonts.ready;
        if (document.fonts.status !== 'loaded') pending.push('fonts');

        for (const image of document.images) {
          const isUsed = image.loading !== 'lazy' || image.getClientRects().length > 0;
          if (!image.getAttribute('src') || !isUsed) continue;
          if (image.complete && image.naturalWidth > 0) await image.decode();
          else pending.push(`image ${image.currentSrc || image.src}`);
        }

        for (const animation of document.getAnimations()) {
          const isFinite = animation.effect?.getComputedTiming().endTime !== Infinity;
          if (isFinite && animation.playState === 'running') pending.push('animation');
        }

        // framer-motion moves elements with inline styles, which
        // getAnimations() does not see; it leaves `none` when it is done.
        for (const node of document.querySelectorAll('[style*="transform"]')) {
          if (getComputedStyle(node).transform !== 'none') pending.push('transform');
        }

        return pending;
      })
    )
    .toEqual([]);
}
