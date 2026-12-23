import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

// T-171: next/font/google downloads the font during `next build`, so a network
// blip was enough to fail a deploy or a required check.

const sourceFiles = readdirSync('src', { recursive: true })
  .map(file => join('src', file))
  .filter(file => /\.(js|jsx|ts|tsx)$/.test(file));

describe('fonts are self-hosted', () => {
  it('nothing under src/ imports next/font/google', () => {
    const offenders = sourceFiles.filter(file =>
      /['"](?:next\/font\/google|@next\/font\/google)['"]/.test(readFileSync(file, 'utf8'))
    );

    expect(sourceFiles.length).toBeGreaterThan(0);
    expect(offenders).toEqual([]);
  });
});
