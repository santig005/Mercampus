import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { seedDatabase } from '../../scripts/seed.mjs';
import { startTestDb, stopTestDb } from '../setup.js';

// Same Clerk stub as seller-availability-override.test.js.
const session = vi.hoisted(() => ({ userId: null }));

vi.mock('@clerk/nextjs/server', () => ({
  auth: async () => ({ userId: session.userId }),
  clerkClient: async () => ({
    users: { getUser: async () => ({ publicMetadata: {} }) },
  }),
}));

const OWNER = 'user_seed_carlos'; // owns the approved seller
const OTHER_SELLER = 'user_seed_laura';

// Monday 10:00 in Bogotá, inside the seed's Monday slot (08:00-16:00).
const NOW = new Date('2024-01-01T15:00:00.000Z');
const END_OF_DAY = '2024-01-02T05:00:00.000Z';
const IN_AN_HOUR = new Date(NOW.getTime() + 60 * 60 * 1000).toISOString();

let sellerRoute;
let Seller;
let ids;

const put = (body, id = ids.approvedSeller) =>
  sellerRoute.PUT(
    new Request('http://localhost/api/sellers', {
      method: 'PUT',
      body: JSON.stringify(body),
      headers: { 'content-type': 'application/json' },
    }),
    { params: Promise.resolve({ id }) }
  );

const dates = async () => {
  const seller = await Seller.findById(ids.approvedSeller).lean();
  return {
    closedUntil: seller.closedUntil?.toISOString() ?? null,
    availabilityOverrideUntil: seller.availabilityOverrideUntil?.toISOString() ?? null,
  };
};

describe('T-218 · "Cerrar por hoy"', () => {
  beforeAll(async () => {
    process.env.MONGO_URI = await startTestDb();
    sellerRoute = await import('@/app/api/sellers/[id]/route');
    ({ Seller } = await import('@/utils/models/sellerSchema'));
  }, 120_000);

  afterAll(async () => {
    await stopTestDb();
  });

  beforeEach(async () => {
    ({ ids } = await seedDatabase());
    session.userId = OWNER;
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('closes until the end of the day in Bogotá, and answers with it', async () => {
    const response = await put({ closedForToday: true });

    expect(response.status).toBe(200);
    const { seller } = await response.json();
    expect(seller.closedUntil).toBe(END_OF_DAY);
    // The request is not a field of the document.
    expect(seller).not.toHaveProperty('closedForToday');
    expect(await dates()).toEqual({ closedUntil: END_OF_DAY, availabilityOverrideUntil: null });
  });

  it('the date is not the client\'s to choose', async () => {
    const response = await put({ closedUntil: '2030-01-01T00:00:00.000Z' });

    expect(response.status).toBe(200);
    expect((await dates()).closedUntil).toBeNull();
    expect((await put({ closedForToday: '2030-01-01' })).status).toBe(400);
  });

  it('closing ends an extraordinary opening, and opening ends the closing', async () => {
    await put({ availabilityOverrideUntil: IN_AN_HOUR });
    await put({ closedForToday: true });
    expect(await dates()).toEqual({ closedUntil: END_OF_DAY, availabilityOverrideUntil: null });

    await put({ availabilityOverrideUntil: IN_AN_HOUR });
    expect(await dates()).toEqual({ closedUntil: null, availabilityOverrideUntil: IN_AN_HOUR });
  });

  it('"Volver a abrir" ends it', async () => {
    await put({ closedForToday: true });
    expect((await put({ closedForToday: false })).status).toBe(200);
    expect(await dates()).toEqual({ closedUntil: null, availabilityOverrideUntil: null });
  });

  // What a profile save sends from a page opened before T-218.
  it('saving the profile with no opening, or a past one, does not reopen it', async () => {
    await put({ closedForToday: true });
    await put({ slogan: 'Nuevo', availabilityOverrideUntil: null, closedUntil: null });
    await put({
      slogan: 'Nuevo',
      availabilityOverrideUntil: new Date(NOW.getTime() - 1000).toISOString(),
    });
    expect((await dates()).closedUntil).toBe(END_OF_DAY);
  });

  it('a page from before it can still send `availability`, which changes nothing', async () => {
    const response = await put({ availability: false });

    expect(response.status).toBe(200);
    const seller = await Seller.findById(ids.approvedSeller).lean();
    expect(seller.availability).toBe(true);
    expect((await dates()).closedUntil).toBeNull();
  });

  it('only for the owner', async () => {
    session.userId = OTHER_SELLER;
    expect((await put({ closedForToday: true })).status).toBe(403);
    session.userId = null;
    expect((await put({ closedForToday: true })).status).toBe(401);
    expect((await dates()).closedUntil).toBeNull();
  });

  it('works on a seller from before the field existed', async () => {
    await Seller.collection.updateOne(
      { businessName: 'Arepas El Parche' },
      { $unset: { closedUntil: '', availabilityOverrideUntil: '' } }
    );
    expect((await put({ closedForToday: true })).status).toBe(200);
    expect((await dates()).closedUntil).toBe(END_OF_DAY);
  });
});
