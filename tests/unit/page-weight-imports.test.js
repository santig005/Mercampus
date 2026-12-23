import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

// T-208: one static import is enough to put these back in the first download
// of every page (Sentry, ~100 KB gzip) or of the landing (framer-motion,
// ~30 KB), and nothing else would fail.
const sources = readdirSync('src', { recursive: true })
  .map(file => file.replaceAll('\\', '/'))
  .filter(file => /\.[jt]sx?$/.test(file))
  .map(file => ({ file, code: readFileSync(join('src', file), 'utf8') }));

// `import type` is left out: it does not reach the bundle.
const staticImport = name =>
  new RegExp(`^(?:import(?! type\\b)|export)\\b[^;'"()]*['"]${name}['"]`, 'm');
const filesImporting = name =>
  sources.filter(({ code }) => staticImport(name).test(code)).map(({ file }) => file).sort();

describe('libraries that must not come with the page (T-208)', () => {
  it('only the server and the late browser file import Sentry', () => {
    expect(filesImporting('@sentry/[^\'"]+')).toEqual([
      'instrumentation.ts',
      'lib/sentry-browser.ts',
    ]);
  });

  it('the late browser file is loaded with import(), never imported', () => {
    expect(filesImporting('[^\'"]*/sentry-browser')).toEqual([]);
    expect(filesImporting('[^\'"]*/instrumentation')).toEqual([]);
  });

  it('nobody imports the full `motion` component or its features directly', () => {
    const heavy = /import\s*\{[^}]*\b(?:motion|domAnimation|domMax)\b[^}]*\}\s*from\s*['"]framer-motion['"]/;
    expect(sources.filter(({ code }) => heavy.test(code)).map(({ file }) => file)).toEqual([]);
    expect(filesImporting('[^\'"]*/animations')).toEqual([]);
  });
});
