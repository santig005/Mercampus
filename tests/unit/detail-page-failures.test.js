import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { connectDB } from '@/utils/connectDB';
import { getProductForPage } from '@/server/products/getPublicProduct';
import { getSellerProductsForPage } from '@/server/products/getSellerProducts';
import { getSellerForPage } from '@/server/sellers/getPublicSeller';

// T-31b: with Mongo down the driver waits 30 s. The visitor gets the error page
// well before that, never a page with holes in it.
vi.mock('@/utils/connectDB', () => ({ connectDB: vi.fn() }));
vi.mock('@clerk/nextjs/server', () => ({ auth: async () => ({ userId: null }) }));

const ID = '64b7f1c2a1b2c3d4e5f60718';

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe.each([
  ['product', getProductForPage],
  ['seller', getSellerForPage],
])('the %s read', (_, read) => {
  it('fails when the database does', async () => {
    connectDB.mockRejectedValue(new Error('down'));
    await expect(read(ID)).rejects.toThrow('down');
  });

  it('fails when the database does not answer', async () => {
    connectDB.mockReturnValue(new Promise(() => {}));
    const outcome = expect(read(ID)).rejects.toThrow('timed out');
    await vi.advanceTimersByTimeAsync(10_000);
    await outcome;
  });
});

it("a seller's products are left to the browser when the read fails", async () => {
  connectDB.mockRejectedValue(new Error('down'));
  await expect(getSellerProductsForPage(ID)).resolves.toBeNull();
});
