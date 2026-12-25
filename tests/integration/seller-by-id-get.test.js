import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { seedDatabase } from '../../scripts/seed.mjs';
import { startTestDb, stopTestDb } from '../setup.js';

// T-170: GET /api/sellers/[id] is public and unauthenticated, and it used to
// accept an email in place of the id - looking the user up by it and
// returning their shop. Anyone could ask whether an email has a store on
// Mercampus and get the store back, and "User not found" vs "Seller not
// found" told them whether the email was registered at all.

// carlos.mesa owns the approved seller in the seed; ana.restrepo is a buyer.
const OWNER_EMAIL = 'carlos.mesa@example.test';
const BUYER_EMAIL = 'ana.restrepo@example.test';
const UNKNOWN_EMAIL = 'nadie@example.test';
const UNKNOWN_ID = '64b7f1c2a1b2c3d4e5f60718';

let route;
let Seller;
let DEFAULT_SELLER_LOGO;
let ids;

describe('GET /api/sellers/[id] (T-170)', () => {
  beforeAll(async () => {
    process.env.MONGO_URI = await startTestDb();
    route = await import('@/app/api/sellers/[id]/route');
    ({ Seller, DEFAULT_SELLER_LOGO } = await import('@/utils/models/sellerSchema'));
  }, 120_000);

  afterAll(async () => {
    await stopTestDb();
  });

  beforeEach(async () => {
    ({ ids } = await seedDatabase());
  });

  const get = id =>
    route.GET(new Request(`http://localhost/api/sellers/${encodeURIComponent(id)}`), {
      params: Promise.resolve({ id }),
    });

  it('200 by id, with the schedules and day names', async () => {
    const response = await get(ids.approvedSeller);

    expect(response.status).toBe(200);
    const { seller } = await response.json();
    expect(seller.businessName).toBe('Arepas El Parche');
    expect(seller.schedules[0].day).toBe('Lunes');
  });

  it("an owner's email no longer returns their shop", async () => {
    const response = await get(OWNER_EMAIL);

    expect(response.status).toBe(400);
    expect(JSON.stringify(await response.json())).not.toContain('Arepas El Parche');
  });

  // The oracle: a registered email and an unknown one must be
  // indistinguishable, including a buyer's (registered, no shop).
  it('registered and unknown emails get the same answer', async () => {
    const answers = await Promise.all(
      [OWNER_EMAIL, BUYER_EMAIL, UNKNOWN_EMAIL].map(async email => {
        const response = await get(email);
        return { status: response.status, body: await response.json() };
      })
    );

    expect(answers[1]).toEqual(answers[0]);
    expect(answers[2]).toEqual(answers[0]);
  });

  it('400, not a 500 carrying a CastError, for a malformed id', async () => {
    const response = await get('not-an-id');

    expect(response.status).toBe(400);
    expect(JSON.stringify(await response.json())).not.toMatch(/CastError|Cast to ObjectId/);
  });

  it('404 for a well-formed id that matches nothing', async () => {
    expect((await get(UNKNOWN_ID)).status).toBe(404);
  });

  // Unchanged on purpose: the admin reviews pending sellers on this page.
  it('still returns a pending seller', async () => {
    const response = await get(ids.pendingSeller);

    expect(response.status).toBe(200);
    const { seller } = await response.json();
    expect(seller._id).toBe(String(ids.pendingSeller));
    expect(seller.phoneNumber).toEqual(expect.any(Number));
  });

  // T-136: no session anywhere in this file, so this is what a stranger gets.
  // The keys are compared exactly, not one by one: a field added to the schema
  // later has to be made public on purpose.
  describe('public fields only (T-136)', () => {
    it.each(['approvedSeller', 'pendingSeller'])('%s', async key => {
      // Every optional field set, so none is absent just for being empty.
      await Seller.findByIdAndUpdate(ids[key], {
        slogan: 'Un eslogan',
        description: 'Una descripción',
        instagramUser: 'arepas',
        paused: true,
        availabilityOverrideUntil: new Date(),
        closedUntil: new Date(Date.now() + 60_000),
      });

      const { seller } = await (await get(ids[key])).json();

      expect(Object.keys(seller).sort()).toEqual(
        [
          '_id',
          'availability',
          'availabilityStatus',
          'businessName',
          'description',
          'instagramUser',
          'logo',
          'phoneNumber',
          'schedules',
          'slogan',
          'university',
        ].sort()
      );
    });

    it('each schedule carries only what the table renders', async () => {
      const { seller } = await (await get(ids.approvedSeller)).json();

      expect(seller.schedules.length).toBeGreaterThan(0);
      for (const schedule of seller.schedules) {
        expect(Object.keys(schedule).sort()).toEqual(['day', 'endTime', 'startTime']);
      }
    });

    // T-218: not the value the scheduled job saved last.
    it('the badge is computed when it is read', async () => {
      await Seller.findByIdAndUpdate(ids.approvedSeller, {
        availability: false,
        availabilityOverrideUntil: new Date(Date.now() + 60_000),
      });
      const status = async () =>
        (await (await get(ids.approvedSeller)).json()).seller.availabilityStatus;

      expect(await status()).toEqual({ state: 'available' });
      await Seller.findByIdAndUpdate(ids.approvedSeller, {
        closedUntil: new Date(Date.now() + 60_000),
      });
      expect(await status()).toMatchObject({ state: 'closed', closedToday: true });
    });

    // Documents older than a field rely on the schema's default. Selecting
    // fields must not lose it, or their logo and badge would disappear.
    it('still fills schema defaults for an old document', async () => {
      await Seller.collection.updateOne(
        { _id: new mongoose.Types.ObjectId(String(ids.approvedSeller)) },
        { $unset: { logo: '', availability: '' } }
      );

      const { seller } = await (await get(ids.approvedSeller)).json();

      expect(seller.logo).toBe(DEFAULT_SELLER_LOGO);
      expect(seller.availability).toBe(true);
    });
  });
});
