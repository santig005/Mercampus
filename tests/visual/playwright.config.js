import { defineConfig } from '@playwright/test';

import { RETURNING_VISITOR } from '../visitor-state.js';

// T-158. Run through scripts/visual.mjs (`npm run test:visual`), which seeds the
// database and builds the app first. Kept out of tests/e2e so the main suite
// does not pick it up.
const PORT = Number(process.env.E2E_PORT || 3100);

const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1280, height: 900 };

const project = (name, viewport, colorScheme) => ({
  name,
  use: { viewport, colorScheme },
});

export default defineConfig({
  testDir: '.',
  outputDir: '../../test-results/visual',
  // No {platform}: the only valid baselines are the GitHub runner's.
  snapshotPathTemplate: '{testDir}/baselines/{arg}{ext}',
  timeout: 90_000,
  workers: 1,
  // A comparison that needs a second try is a broken wait: fix that instead.
  retries: 0,
  reporter: [['list']],
  expect: {
    timeout: 20_000,
    toHaveScreenshot: {
      animations: 'disabled',
      // Per-pixel colour distance. Two GitHub runners disagree by up to 3 levels
      // out of 255 on a few dozen edge pixels; this forgives about 5. It has to
      // stay below 7, the distance between `bg-primary` (#f8f8f8) and white.
      // Playwright's default (0.2) forgives about 50.
      threshold: 0.02,
      maxDiffPixels: 0,
    },
  },
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: 'es-CO',
    timezoneId: 'America/Bogota',
    // T-219: no question about the university in the photographs.
    storageState: RETURNING_VISITOR,
    contextOptions: { reducedMotion: 'reduce' },
  },
  // The theme comes from the OS setting, like a first visit (T-179).
  projects: [
    project('phone-light', PHONE, 'light'),
    project('phone-dark', PHONE, 'dark'),
    project('desktop-light', DESKTOP, 'light'),
    project('desktop-dark', DESKTOP, 'dark'),
  ],
  webServer: {
    command: `npx next start -p ${PORT}`,
    cwd: '../..',
    url: `http://localhost:${PORT}/antojos`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
