import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { seedDatabase } from '../../scripts/seed.mjs';
import { startTestDb, stopTestDb } from '../setup.js';

const session = vi.hoisted(() => ({ userId: null }));

vi.mock('@clerk/nextjs/server', () => ({
  auth: async () => ({ userId: session.userId }),
  clerkClient: async () => ({
    users: { getUser: async () => ({ publicMetadata: {} }) },
  }),
}));

// From the seed.
const BUYER = 'user_seed_ana'; // no store
const OWNER = 'user_seed_carlos'; // owns the approved store

let sellersRoute;
let sellerRoute;
let schedulesRoute;
let productsRoute;
let Product;
let Schedule;
let Seller;
let User;
let ids;

beforeAll(async () => {
  process.env.MONGO_URI = await startTestDb();
  sellersRoute = await import('@/app/api/sellers/route.js');
  sellerRoute = await import('@/app/api/sellers/[id]/route.js');
  schedulesRoute = await import('@/app/api/schedules/route.js');
  productsRoute = await import('@/app/api/products/route.js');
  ({ Product } = await import('@/utils/models/productSchema'));
  ({ Schedule } = await import('@/utils/models/scheduleSchema'));
  ({ Seller } = await import('@/utils/models/sellerSchema'));
  ({ User } = await import('@/utils/models/userSchema'));
}, 120_000);

afterAll(async () => {
  await stopTestDb();
});

beforeEach(async () => {
  ({ ids } = await seedDatabase());
  session.userId = null;
});

afterEach(() => {
  vi.restoreAllMocks();
});

const jsonRequest = (method, body) =>
  new Request('http://localhost/api', {
    method,
    body: JSON.stringify(body),
    headers: { 'content-type': 'application/json' },
  });

const fieldsOf = async response => (await response.json()).fields.map(({ field }) => field);

describe('T-197 · GET /api/sellers query', () => {
  const get = query => sellersRoute.GET(new Request(`http://localhost/api/sellers${query}`));
  const names = async query => {
    const response = await get(query);
    expect(response.status).toBe(200);
    return (await response.json()).sellers.map(({ businessName }) => businessName);
  };

  it('400 for a section that does not exist', async () => {
    const response = await get('?section=otra');

    expect(response.status).toBe(400);
    expect(await fieldsOf(response)).toEqual(['section']);
  });

  it('400 for a university longer than any name', async () => {
    const response = await get(`?university=${'x'.repeat(121)}`);

    expect(response.status).toBe(400);
    expect(await fieldsOf(response)).toEqual(['university']);
  });

  it('missing or empty values still mean no filter', async () => {
    for (const query of ['', '?', '?university=&section=']) {
      expect(await names(query)).toEqual(['Arepas El Parche']);
    }
  });

  it('what SellerGrid sends still works, and an unknown university is an empty list', async () => {
    expect(await names('?university=Universidad+EAFIT&section=antojos')).toEqual([
      'Arepas El Parche',
    ]);
    // The seeded store sells in both sections.
    expect(await names('?university=Universidad+EAFIT&section=marketplace')).toEqual([
      'Arepas El Parche',
    ]);
    await Product.deleteMany({ section: 'marketplace' });
    expect(await names('?university=Universidad+EAFIT&section=marketplace')).toEqual([]);
    expect(await names('?university=Otra+Universidad&section=antojos')).toEqual([]);
  });
});

describe('T-197 · PUT /api/sellers/[id] id', () => {
  const put = id =>
    sellerRoute.PUT(jsonRequest('PUT', { slogan: 'Nuevo' }), {
      params: Promise.resolve({ id }),
    });

  it('400 for a malformed id, before anything else', async () => {
    for (const userId of [OWNER, null]) {
      session.userId = userId;
      for (const id of ['no-es-un-id', 'undefined']) {
        const response = await put(id);
        expect(response.status).toBe(400);
        expect((await response.json()).message).toBe('Datos inválidos');
      }
    }
  });
});

describe('T-197 · POST /api/schedules rules', () => {
  const MAX_ENTRIES = 168;
  const slot = { day: 'Martes', startTime: '09:00', endTime: '17:00' };
  const save = schedules =>
    schedulesRoute.POST(jsonRequest('POST', { sellerId: ids.approvedSeller, schedules }));
  const stored = () => Schedule.countDocuments({ sellerId: ids.approvedSeller });

  beforeEach(() => {
    session.userId = OWNER;
  });

  it('400 when an entry ends before or when it starts, and the schedule stays', async () => {
    const before = await stored();

    for (const endTime of ['08:59', '09:00']) {
      const response = await save([slot, { ...slot, endTime }]);
      expect(response.status).toBe(400);
      expect(await fieldsOf(response)).toEqual(['schedules.1.endTime']);
    }
    expect(await stored()).toBe(before);
  });

  it('400 over the cap, 200 at the cap', async () => {
    const before = await stored();

    const over = await save(Array(MAX_ENTRIES + 1).fill(slot));
    expect(over.status).toBe(400);
    expect(await fieldsOf(over)).toEqual(['schedules']);
    expect(await stored()).toBe(before);

    expect((await save(Array(MAX_ENTRIES).fill(slot))).status).toBe(200);
    expect(await stored()).toBe(MAX_ENTRIES);
  });

  it("accepts the editor's extremes: its whole day, and one minute", async () => {
    const response = await save([
      { day: 'Lunes', startTime: '06:00', endTime: '21:00' },
      { day: 'Lunes', startTime: '09:59', endTime: '10:00' },
    ]);

    expect(response.status).toBe(200);
  });

  it('every seeded schedule can be saved again as it is', async () => {
    const { daysES } = await import('@/utils/resources/days');
    const seeded = await Schedule.find({ sellerId: ids.approvedSeller }).lean();
    expect(seeded.length).toBeGreaterThan(0);

    const response = await save(
      seeded.map(({ day, startTime, endTime }) => ({
        day: daysES[day - 1],
        startTime,
        endTime,
      }))
    );

    expect(response.status).toBe(200);
  });
});

describe('T-197 · GET /api/products failure', () => {
  it('a database failure is a 500 in the shared shape, without its message', async () => {
    vi.spyOn(Product, 'find').mockImplementation(() => {
      throw new Error('secret driver detail');
    });

    const response = await productsRoute.GET(
      new Request('http://localhost/api/products?section=antojos')
    );

    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ message: 'Error interno del servidor' });
  });
});

describe('T-197 · POST /api/sellers with a store already', () => {
  const form = { businessName: 'Postres Ana', phoneNumber: '3001234567' };
  const register = (data = form) => sellersRoute.POST(jsonRequest('POST', data));
  const user = clerkId => User.findOne({ clerkId }).lean();

  it('the same form twice: 201, then 409 and still one store', async () => {
    session.userId = BUYER;
    const before = await Seller.countDocuments();

    const first = await register();
    expect(first.status).toBe(201);
    const { seller } = await first.json();

    const second = await register();
    expect(second.status).toBe(409);
    expect((await second.json()).message).toMatch(/ya tiene un negocio/);

    expect(await Seller.countDocuments()).toBe(before + 1);
    expect((await user(BUYER)).sellerId.toString()).toBe(seller._id);
  });

  it('the owner of an approved store keeps it', async () => {
    session.userId = OWNER;
    const before = await Seller.countDocuments();

    expect((await register()).status).toBe(409);

    expect(await Seller.countDocuments()).toBe(before);
    expect((await user(OWNER)).sellerId.toString()).toBe(ids.approvedSeller);
  });

  it('two at the same moment leave one store, the one the account points to', async () => {
    session.userId = BUYER;

    const statuses = (await Promise.all([register(), register()])).map(({ status }) => status);

    expect(statuses.sort()).toEqual([201, 409]);
    const account = await user(BUYER);
    const stores = await Seller.find({ userId: account._id }).lean();
    expect(stores.map(({ _id }) => _id.toString())).toEqual([account.sellerId.toString()]);
  });

  it('a store whose link was lost is linked again, not duplicated', async () => {
    session.userId = OWNER;
    await User.updateOne({ clerkId: OWNER }, { $unset: { sellerId: '' } });
    const before = await Seller.countDocuments();

    expect((await register()).status).toBe(409);

    expect(await Seller.countDocuments()).toBe(before);
    expect((await user(OWNER)).sellerId.toString()).toBe(ids.approvedSeller);
  });

  it('a link to a store that no longer exists does not block registering', async () => {
    session.userId = OWNER;
    await Seller.deleteOne({ _id: ids.approvedSeller });

    expect((await register()).status).toBe(201);
  });

  it('a failed link leaves no store behind', async () => {
    session.userId = BUYER;
    const before = await Seller.countDocuments();
    vi.spyOn(User, 'updateOne').mockImplementationOnce(() => {
      throw new Error('connection lost');
    });

    expect((await register()).status).toBe(500);
    expect(await Seller.countDocuments()).toBe(before);
  });

  it('an invalid form is still a 400', async () => {
    session.userId = OWNER;

    expect((await register({ ...form, businessName: ' ' })).status).toBe(400);
  });
});
