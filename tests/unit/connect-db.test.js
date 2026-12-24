// T-223: what connectDB does while the database is missing. Mongoose's connect()
// is a stand-in: the point is how many times it is called and who waits for it.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DATABASE_UNAVAILABLE, lostDatabase } from '@/lib/database-unavailable';

const connect = vi.hoisted(() => vi.fn());
vi.mock('mongoose', async original => ({ ...(await original()), connect }));

const CONNECTED = { connection: { db: { databaseName: 'test' } } };

let connectDB;
beforeEach(async () => {
  vi.resetModules();
  vi.stubEnv('MONGO_URI', 'mongodb://db.invalid/test');
  connect.mockReset();
  ({ connectDB } = await import('@/utils/connectDB'));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe('connectDB', () => {
  it('two callers share one attempt, and both hear that it failed', async () => {
    connect.mockRejectedValue(new Error('querySrv ENOTFOUND'));

    const results = await Promise.allSettled([connectDB(), connectDB()]);

    expect(connect).toHaveBeenCalledTimes(1);
    for (const { status, reason } of results) {
      expect(status).toBe('rejected');
      expect(reason.digest).toBe(DATABASE_UNAVAILABLE);
    }
  });

  it('connects by itself once the database is back', async () => {
    connect.mockRejectedValueOnce(new Error('down')).mockResolvedValue(CONNECTED);

    await Promise.allSettled([connectDB(), connectDB()]);
    await connectDB();
    await connectDB();

    // One that failed, one that worked, and none after that.
    expect(connect).toHaveBeenCalledTimes(2);
  });

  it('gives up after eight seconds when nobody answers', async () => {
    vi.useFakeTimers();
    connect.mockReturnValue(new Promise(() => {}));

    const settled = vi.fn();
    connectDB().catch(settled);
    await vi.advanceTimersByTimeAsync(7900);
    expect(settled).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(200);

    expect(settled).toHaveBeenCalledWith(
      expect.objectContaining({ digest: DATABASE_UNAVAILABLE })
    );
  });
});

describe('lostDatabase', () => {
  const named = name => Object.assign(new Error('x'), { name });

  it.each(['MongoServerSelectionError', 'MongoNetworkError'])('%s is the database', name =>
    expect(lostDatabase(named(name))).toBe(true)
  );

  it("so is Mongoose's own wait", () =>
    expect(
      lostDatabase(new Error('Operation `users.findOne()` buffering timed out after 10000ms'))
    ).toBe(true));

  it.each([named('CastError'), new Error('x'), undefined])('%s is not', error =>
    expect(lostDatabase(error)).toBe(false)
  );
});
