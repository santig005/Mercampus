import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { getSharedItemMetadata } from '@/server/metadata/getSharedItemMetadata';
import { connectDB } from '@/utils/connectDB';

// T-212. What is read from the database is in tests/integration; this is when it
// is asked at all, and that a failure leaves the list's own metadata.
vi.mock('@/utils/connectDB', () => ({ connectDB: vi.fn() }));
vi.mock('next-intl/server', () => ({ getTranslations: async () => key => key }));

const ID = '64b7f1c2a1b2c3d4e5f60718';

beforeEach(() => {
  vi.useFakeTimers();
  connectDB.mockReset();
});
afterEach(() => vi.useRealTimers());

it.each([
  [{}],
  [{ product: 'mango', category: 'Frutas', sellerId: ID }],
  [{ producto: '' }],
  [{ producto: 'not-an-id' }],
  [{ producto: `${ID}0` }],
  [{ producto: '$ne' }],
  [{ vendedor: '../admin' }],
  [{ producto: ['not-an-id', ID] }],
])('does not touch the database for %j', async searchParams => {
  await expect(getSharedItemMetadata(searchParams, 'es')).resolves.toBeNull();
  expect(connectDB).not.toHaveBeenCalled();
});

describe.each(['producto', 'vendedor'])('?%s= with the database', param => {
  it('down: no preview, and no error', async () => {
    connectDB.mockRejectedValue(new Error('down'));
    await expect(getSharedItemMetadata({ [param]: ID }, 'es')).resolves.toBeNull();
  });

  it('slow: no preview, soon', async () => {
    connectDB.mockReturnValue(new Promise(() => {}));
    const outcome = expect(getSharedItemMetadata({ [param]: ID }, 'es')).resolves.toBeNull();
    await vi.advanceTimersByTimeAsync(3000);
    await outcome;
  });
});
