import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { seedDatabase } from '../../scripts/seed.mjs';
import { startTestDb, stopTestDb } from '../setup.js';

// T-191: GET /api/schedules/[id] follows the other public reads - a validated
// id, publicSchedules() and publicSellerFilter() - and GET /api/schedules,
// which nothing called, is gone.
const session = vi.hoisted(() => ({ userId: null, publicMetadata: {} }));

vi.mock('@clerk/nextjs/server', () => ({
  auth: async () => ({ userId: session.userId }),
  clerkClient: async () => ({
    users: { getUser: async () => ({ publicMetadata: session.publicMetadata }) },
  }),
}));

// From the seed; the admin has no Mongo User document on purpose.
const APPROVED_OWNER = 'user_seed_carlos';
const PENDING_OWNER = 'user_seed_laura';
const ADMIN = 'user_admin_without_mongo_document';
const UNKNOWN_ID = 'f'.repeat(24);

// The seed gives both sellers the same week.
const SEEDED_WEEK = [
  { day: 'Lunes', startTime: '08:00', endTime: '16:00' },
  { day: 'Miércoles', startTime: '08:00', endTime: '16:00' },
  { day: 'Viernes', startTime: '10:00', endTime: '18:00' },
];

const signInAs = (clerkId, publicMetadata = {}) => {
  session.userId = clerkId;
  session.publicMetadata = publicMetadata;
};

let route;
let listRoute;
let Seller;
let ids;

beforeAll(async () => {
  process.env.MONGO_URI = await startTestDb();
  route = await import('@/app/api/schedules/[id]/route.js');
  listRoute = await import('@/app/api/schedules/route.js');
  ({ Seller } = await import('@/utils/models/sellerSchema'));
}, 120_000);

afterAll(async () => {
  await stopTestDb();
});

beforeEach(async () => {
  ({ ids } = await seedDatabase());
  signInAs(null);
});

const get = id =>
  route.GET(new Request(`http://localhost/api/schedules/${id}`), {
    params: Promise.resolve({ id }),
  });

const read = async id => {
  const response = await get(id);
  expect(response.status).toBe(200);
  return response.json();
};

describe('GET /api/schedules/[id] (T-191)', () => {
  it('answers a signed-out visitor with only day, startTime and endTime', async () => {
    expect(await read(ids.approvedSeller)).toEqual({ schedules: SEEDED_WEEK });
  });

  it('an uppercase id finds the same schedules', async () => {
    expect(await read(ids.approvedSeller.toUpperCase())).toEqual({ schedules: SEEDED_WEEK });
  });

  it('400, not 500, for a malformed id', async () => {
    expect((await get('not-an-id')).status).toBe(400);
  });

  describe.each([
    {
      state: 'pending',
      sellerKey: 'pendingSeller',
      owner: PENDING_OWNER,
      other: APPROVED_OWNER,
      arrange: async () => {},
    },
    {
      state: 'paused',
      sellerKey: 'approvedSeller',
      owner: APPROVED_OWNER,
      other: PENDING_OWNER,
      arrange: async () => {
        await Seller.findByIdAndUpdate(ids.approvedSeller, { paused: true });
      },
    },
  ])('a $state seller', ({ sellerKey, owner, other, arrange }) => {
    beforeEach(arrange);

    it('looks like an unknown id to a visitor and to another seller', async () => {
      const unknown = await read(UNKNOWN_ID);
      expect(unknown).toEqual({ schedules: [] });

      expect(await read(ids[sellerKey])).toEqual(unknown);
      signInAs(other);
      expect(await read(ids[sellerKey])).toEqual(unknown);
    });

    // The schedule editor loads this and saves by replacing everything, so an
    // empty answer here would cost the owner their schedule.
    it('still answers its owner in full', async () => {
      signInAs(owner);
      expect(await read(ids[sellerKey])).toEqual({ schedules: SEEDED_WEEK });
    });

    it('still answers an admin in full', async () => {
      signInAs(ADMIN, { role: 'admin' });
      expect(await read(ids[sellerKey])).toEqual({ schedules: SEEDED_WEEK });
    });
  });
});

describe('GET /api/schedules (T-191)', () => {
  it('no longer exists, and POST does', () => {
    expect(listRoute.GET).toBeUndefined();
    expect(listRoute.POST).toBeTypeOf('function');
  });
});
