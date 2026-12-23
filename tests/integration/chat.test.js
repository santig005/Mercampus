import mongoose from 'mongoose';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { seedDatabase } from '../../scripts/seed.mjs';
import { startTestDb, stopTestDb } from '../setup.js';

// T-41 prototype. Same Clerk stub as the other route tests.
const session = vi.hoisted(() => ({ userId: null }));
vi.mock('@clerk/nextjs/server', () => ({
  auth: async () => ({ userId: session.userId }),
}));
// Its real entry only loads under React's server condition.
vi.mock('next-intl/server', () => ({ getTranslations: async () => key => key }));

const BUYER = 'user_seed_ana';
const SELLER = 'user_seed_carlos'; // owns the approved seller
const OTHER_SELLER = 'user_seed_laura';
const OTHER_BUYER = 'user_chat_diego';
const UNKNOWN_ID = '64b7f1c2a1b2c3d4e5f60718';

let chatRoute;
let threadRoute;
let page;
let Conversation;
let Message;
let User;
let Seller;
let RATE_LIMITS;
let MAX;
let ids;

const request = (method, body) =>
  new Request('http://localhost/api/chat', {
    method,
    headers: { 'content-type': 'application/json' },
    ...(body !== undefined && {
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
  });
const at = id => ({ params: Promise.resolve({ id }) });

const as = clerkId => {
  session.userId = clerkId;
  return {
    list: () => chatRoute.GET(),
    start: body => chatRoute.POST(request('POST', body)),
    read: id => threadRoute.GET(request('GET'), at(id)),
    send: (id, body) => threadRoute.POST(request('POST', body), at(id)),
    mark: (id, lastMessageId) =>
      threadRoute.PATCH(request('PATCH', { lastMessageId }), at(id)),
  };
};

const startOne = async (text = '¿Queda arepa?') => {
  const res = await as(BUYER).start({ productId: ids.approvedProduct, text });
  expect(res.status).toBe(201);
  return (await res.json()).conversationId;
};
const threadFor = async (who, id) => (await as(who).read(id)).json();
const listFor = async who => (await (await as(who).list()).json()).conversations;

beforeAll(async () => {
  process.env.MONGO_URI = await startTestDb();
  chatRoute = await import('@/app/api/chat/route.js');
  threadRoute = await import('@/app/api/chat/[id]/route.js');
  page = await import('@/app/antojos/messages/page.jsx');
  ({ Conversation, Message } = await import('@/utils/models/chatSchema'));
  ({ User } = await import('@/utils/models/userSchema'));
  ({ Seller } = await import('@/utils/models/sellerSchema'));
  ({ RATE_LIMITS } = await import('@/server/rate-limit/rateLimit'));
  ({ CHAT_MESSAGE_MAX: MAX } = await import('@/lib/validators/chat'));
}, 120_000);

afterAll(async () => {
  vi.unstubAllEnvs();
  await stopTestDb();
});

beforeEach(async () => {
  ({ ids } = await seedDatabase());
  await User.create({
    clerkId: OTHER_BUYER,
    name: 'Diego',
    email: 'diego@example.test',
  });
  await Promise.all([Conversation.deleteMany({}), Message.deleteMany({})]);
  session.userId = null;
  vi.stubEnv('CHAT_ENABLED', 'true');
});

// First on purpose: no test has used the chat yet, so the last check can see
// whether loading it touched the database.
describe('T-41 · switched off', () => {
  it.each([undefined, '', 'false', '1', 'TRUE'])(
    'CHAT_ENABLED=%s: every endpoint answers 404 to a signed-in user',
    async value => {
      vi.stubEnv('CHAT_ENABLED', value);
      const buyer = as(BUYER);
      const responses = [
        await buyer.list(),
        await buyer.start({ productId: ids.approvedProduct, text: 'Hola' }),
        await buyer.read(UNKNOWN_ID),
        await buyer.send(UNKNOWN_ID, { text: 'Hola' }),
        await buyer.mark(UNKNOWN_ID, UNKNOWN_ID),
      ];
      for (const res of responses) {
        expect(res.status).toBe(404);
        // Not "Conversación no encontrada.", which would mean the code ran.
        expect(await res.json()).toEqual({ error: 'No encontrado.' });
      }
    }
  );

  it('the page is a 404 too, from generateMetadata and from its body', async () => {
    vi.stubEnv('CHAT_ENABLED', '');
    session.userId = BUYER;
    const notFound = { digest: expect.stringContaining('404') };
    await expect(page.generateMetadata()).rejects.toMatchObject(notFound);
    await expect(
      page.default({ searchParams: Promise.resolve({}) })
    ).rejects.toMatchObject(notFound);
  });

  it('creates no collection', async () => {
    const names = (await mongoose.connection.db.listCollections().toArray()).map(
      collection => collection.name
    );
    expect(names).not.toContain('conversations');
    expect(names).not.toContain('messages');
  });
});

describe('T-41 · who can read and write', () => {
  it('buyer and seller hold one conversation', async () => {
    const id = await startOne();
    expect((await as(SELLER).send(id, { text: 'Sí, dos' })).status).toBe(201);

    const buyerView = await threadFor(BUYER, id);
    expect(buyerView).toMatchObject({
      role: 'buyer',
      counterpart: 'Arepas El Parche',
      product: { name: 'Arepa de queso', path: `/antojos/${ids.approvedProduct}` },
    });
    expect(buyerView.messages.map(m => [m.text, m.fromMe])).toEqual([
      ['¿Queda arepa?', true],
      ['Sí, dos', false],
    ]);

    const sellerView = await threadFor(SELLER, id);
    expect(sellerView).toMatchObject({ role: 'seller', counterpart: 'Ana' });
    expect(sellerView.messages.map(m => m.fromMe)).toEqual([false, true]);
  });

  it('401s every endpoint without a session', async () => {
    const id = await startOne();
    const nobody = as(null);
    for (const res of [
      await nobody.list(),
      await nobody.start({ productId: ids.approvedProduct, text: 'Hola' }),
      await nobody.read(id),
      await nobody.send(id, { text: 'Hola' }),
      await nobody.mark(id, UNKNOWN_ID),
    ]) {
      expect(res.status).toBe(401);
    }
  });

  it.each([
    ['another buyer', OTHER_BUYER],
    ['another seller', OTHER_SELLER],
  ])('%s cannot read, write, mark or list it', async (_label, outsider) => {
    const id = await startOne();
    const [{ id: messageId }] = (await threadFor(BUYER, id)).messages;

    const them = as(outsider);
    const read = await them.read(id);
    expect(read.status).toBe(404);
    expect(await read.text()).not.toContain('arepa');
    expect((await them.send(id, { text: 'Hola' })).status).toBe(404);
    expect((await them.mark(id, messageId)).status).toBe(404);
    expect(await listFor(outsider)).toEqual([]);
    expect(await Message.countDocuments()).toBe(1);
  });

  it('takes the sender from the session, whatever the body claims', async () => {
    const id = await startOne();
    await as(BUYER).send(id, { text: 'Hola', senderRole: 'seller', fromMe: false });

    const saved = await Message.findOne({ text: 'Hola' }).lean();
    expect(saved.senderRole).toBe('buyer');
  });

  it('does not open a conversation with a seller the public cannot see', async () => {
    const start = productId => as(BUYER).start({ productId, text: 'Hola' });
    expect((await start(ids.pendingProduct)).status).toBe(404);
    expect((await start(UNKNOWN_ID)).status).toBe(404);

    await Seller.updateOne({ _id: ids.approvedSeller }, { paused: true });
    expect((await start(ids.approvedProduct)).status).toBe(404);
    expect(await Conversation.countDocuments()).toBe(0);
  });

  it('does not let a seller write to their own product', async () => {
    const res = await as(SELLER).start({ productId: ids.approvedProduct, text: 'Hola' });
    expect(res.status).toBe(409);
    expect(await Conversation.countDocuments()).toBe(0);
  });

  it('two simultaneous first messages end in one conversation', async () => {
    const [a, b] = await Promise.all([startOne('Uno'), startOne('Dos')]);
    expect(a).toBe(b);
    expect(await Conversation.countDocuments()).toBe(1);
    expect(await Message.countDocuments()).toBe(2);
  });
});

describe('T-41 · validation and limits', () => {
  it('accepts a message at the limit and 400s one past it', async () => {
    const id = await startOne();
    expect((await as(BUYER).send(id, { text: 'a'.repeat(MAX) })).status).toBe(201);
    expect((await as(BUYER).send(id, { text: 'a'.repeat(MAX + 1) })).status).toBe(400);
    const start = await as(OTHER_BUYER).start({
      productId: ids.approvedProduct,
      text: 'a'.repeat(MAX + 1),
    });
    expect(start.status).toBe(400);
    expect(await Message.countDocuments()).toBe(2);
  });

  it.each([
    ['blank text', { text: '  \n ' }],
    ['no text', {}],
    ['an object as text', { text: { $ne: null } }],
    ['broken JSON', '{"text":'],
  ])('400s %s', async (_label, body) => {
    const id = await startOne();
    expect((await as(BUYER).send(id, body)).status).toBe(400);
    expect(await Message.countDocuments()).toBe(1);
  });

  it('refuses ids that are not ids', async () => {
    expect((await as(BUYER).start({ productId: { $ne: null }, text: 'Hola' })).status).toBe(400);
    const id = await startOne();
    expect((await as(BUYER).mark(id, 'nope')).status).toBe(400);
    expect((await as(BUYER).read('nope')).status).toBe(404);
  });

  it('stores markup exactly as typed', async () => {
    const text = '<img src=x onerror=alert(1)> & <b>hola</b>';
    const id = await startOne(text);
    expect((await threadFor(SELLER, id)).messages[0].text).toBe(text);
  });

  it('429s one message over the limit, per person', async () => {
    const id = await startOne();
    for (let i = 0; i < RATE_LIMITS.chatMessage.limit; i += 1) {
      expect((await as(BUYER).send(id, { text: `m${i}` })).status).toBe(201);
    }
    expect((await as(BUYER).send(id, { text: 'otro' })).status).toBe(429);
    expect((await as(SELLER).send(id, { text: 'Calma' })).status).toBe(201);
  });

  it('429s starting conversations over their own limit', async () => {
    const start = () => as(BUYER).start({ productId: ids.approvedProduct, text: 'Hola' });
    for (let i = 0; i < RATE_LIMITS.chatStart.limit; i += 1) {
      expect((await start()).status).toBe(201);
    }
    expect((await start()).status).toBe(429);
  });
});

describe('T-41 · unread mark', () => {
  it('shows for the receiver only, and goes away once they read it', async () => {
    const id = await startOne();
    expect(await listFor(BUYER)).toMatchObject([{ id, unread: false }]);
    expect(await listFor(SELLER)).toMatchObject([
      { id, unread: true, lastMessage: { text: '¿Queda arepa?', fromMe: false } },
    ]);

    const { messages } = await threadFor(SELLER, id);
    // Opening the thread is a plain read: it must not clear the mark by itself.
    expect((await listFor(SELLER))[0].unread).toBe(true);

    expect((await as(SELLER).mark(id, messages[0].id)).status).toBe(204);
    expect((await listFor(SELLER))[0].unread).toBe(false);
  });

  it('a message that arrives after the one read stays unread', async () => {
    const id = await startOne();
    const seen = (await threadFor(SELLER, id)).messages[0].id;
    await new Promise(resolve => setTimeout(resolve, 5));
    await as(BUYER).send(id, { text: '¿Hola?' });

    await as(SELLER).mark(id, seen);
    expect((await listFor(SELLER))[0].unread).toBe(true);
  });
});
