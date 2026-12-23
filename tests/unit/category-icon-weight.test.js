import { readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// The category chips draw these at 32x32 CSS px and they load on every listing
// visit. 96px (3x density) fits comfortably under this budget; a source-size
// export (they were up to 1250px and 340 KB) does not. See T-180.
const ICON_DIR = path.resolve(__dirname, '../../public/images/category');
const MAX_BYTES = 16 * 1024;

describe('category icon weight', () => {
  it.each(readdirSync(ICON_DIR))('%s stays under the byte budget', file => {
    expect(statSync(path.join(ICON_DIR, file)).size).toBeLessThanOrEqual(MAX_BYTES);
  });
});
