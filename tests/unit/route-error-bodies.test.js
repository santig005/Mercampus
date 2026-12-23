import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { POST as postProduct } from '@/app/api/products/route';
import { POST as postSchedules } from '@/app/api/schedules/route';
import { GET as getAvailability } from '@/app/api/sellers/availability/route';
import { connectDB } from '@/utils/connectDB';
import { User } from '@/utils/models/userSchema';

vi.mock('@/utils/connectDB', () => ({ connectDB: vi.fn() }));
vi.mock('@/server/rate-limit/rateLimit', () => ({ enforceRateLimit: async () => null }));
vi.mock('@clerk/nextjs/server', () => ({ auth: async () => ({ userId: 'user_buyer' }) }));

const request = (method, headers) =>
  new Request('http://localhost/api', { method, headers });

beforeEach(() => {
  vi.stubEnv('CRON_SECRET', 'test-only');
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

it('POST /api/products tells a non-seller why under the key the page reads', async () => {
  connectDB.mockResolvedValue(undefined);
  vi.spyOn(User, 'findOne').mockReturnValue({
    select: () => ({ lean: async () => ({ sellerId: null }) }),
  });

  const response = await postProduct(request('POST'));

  expect(response.status).toBe(403);
  expect(await response.json()).toEqual({ message: 'El usuario no es un vendedor' });
});

describe('a failed database connection gets the generic 500 body', () => {
  it.each([
    ['POST /api/schedules', () => postSchedules(request('POST'))],
    [
      'GET /api/sellers/availability',
      () => getAvailability(request('GET', { authorization: 'Bearer test-only' })),
    ],
  ])('%s', async (_, call) => {
    connectDB.mockRejectedValue(new Error('down'));

    const response = await call();

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ message: 'Error interno del servidor' });
  });
});
