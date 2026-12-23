import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

import mongoose from 'mongoose';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { backupDatabase } from '../../scripts/lib/db-backup.mjs';
import { restoreBackup } from '../../scripts/lib/db-restore.mjs';
import { seedDatabase } from '../../scripts/seed.mjs';
import { startTestDb, stopTestDb } from '../setup.js';

import { productQuerySchema } from '@/lib/validators/product';
import { getPublicProduct } from '@/server/products/getPublicProduct';
import { listProducts } from '@/server/products/listProducts';
import { getPublicSeller } from '@/server/sellers/getPublicSeller';
import { Product } from '@/utils/models/productSchema';
import { RateLimit } from '@/utils/models/rateLimitSchema';
import { Schedule } from '@/utils/models/scheduleSchema';
import { Seller } from '@/utils/models/sellerSchema';
import { User } from '@/utils/models/userSchema';

const { Double, Int32, Long, Decimal128 } = mongoose.mongo.BSON;
const run = promisify(execFile);

let client;
let serverUri;
let root;
let ids;
let backup;

const uriFor = database => {
  const uri = new URL(serverUri);
  uri.pathname = `/${database}`;
  return uri.href;
};

/** Every document as its raw BSON bytes: equal bytes, equal types. */
const contents = async database => {
  const db = client.db(database);
  const result = {};
  for (const { name, options } of await db.listCollections().toArray()) {
    const documents = await db.collection(name).find({}, { raw: true }).sort({ _id: 1 }).toArray();
    const indexes = await db.collection(name).indexes();
    result[name] = {
      options,
      documents: documents.map(bytes => Buffer.from(bytes).toString('hex')),
      indexes: indexes.sort((a, b) => a.name.localeCompare(b.name)),
    };
  }
  return result;
};

/** The same database, as the script wrote it before T-157a. */
const writeLegacyBackup = async () => {
  const folder = await mkdtemp(path.join(root, 'legacy-'));
  const resumen = {};
  for (const name of ['users', 'sellers', 'products', 'schedules']) {
    const documents = await client.db('source').collection(name).find({}).toArray();
    await writeFile(path.join(folder, `${name}.json`), JSON.stringify(documents, null, 2));
    resumen[name] = documents.length;
  }
  await writeFile(
    path.join(folder, '_meta.json'),
    JSON.stringify({ host: 'localhost', database: 'source', fecha: 'x', resumen })
  );
  return folder;
};

/** What the app answers when it runs against `database`. */
const askTheApp = async database => {
  await mongoose.disconnect();
  await mongoose.connect(uriFor(database), { autoIndex: false, autoCreate: false });
  const query = productQuerySchema.parse({ section: 'antojos', limit: 10 });
  const answers = {
    listing: await listProducts(query),
    product: await getPublicProduct(ids.approvedProduct),
    seller: await getPublicSeller(ids.approvedSeller),
  };
  return JSON.parse(JSON.stringify(answers));
};

beforeAll(async () => {
  serverUri = await startTestDb();
  await mongoose.disconnect();
  await mongoose.connect(uriFor('source'));
  ({ ids } = await seedDatabase());
  await Promise.all(
    [Product, RateLimit, Schedule, Seller, User].map(model => model.syncIndexes())
  );

  client = await new mongoose.mongo.MongoClient(serverUri).connect();
  // What the seed does not have: the numeric types plain JSON confuses, an
  // empty collection, one with options, and an index with a filter.
  const db = client.db('source');
  await db.collection('oddities').insertOne({
    double: new Double(5),
    int: new Int32(5),
    long: Long.fromString('9007199254740993'),
    decimal: Decimal128.fromString('1.10'),
    pattern: /^a/i,
    nothing: null,
  });
  await db.collection('oddities').createIndex(
    { int: 1, double: -1 },
    { name: 'filtered', unique: true, partialFilterExpression: { int: { $gt: 1 } } }
  );
  await db.createCollection('empty', { capped: true, size: 4096 });

  root = await mkdtemp(path.join(tmpdir(), 'mercampus-backup-'));
  backup = await backupDatabase({ uri: uriFor('source'), root });
}, 120_000);

afterAll(async () => {
  await client?.close();
  await stopTestDb();
  if (root) await rm(root, { recursive: true, force: true });
});

describe('the old format, inserted as its header said', () => {
  it('gives documents the app cannot find', async () => {
    const folder = await writeLegacyBackup();
    const products = JSON.parse(await readFile(path.join(folder, 'products.json'), 'utf8'));
    await client.db('naive').collection('products').insertMany(products);

    const copy = client.db('naive').collection('products');
    expect(await copy.countDocuments()).toBe(products.length);
    const _id = new mongoose.Types.ObjectId(ids.approvedProduct);
    expect(await copy.findOne({ _id })).toBeNull();
    expect(await copy.findOne({ _id: ids.approvedProduct })).not.toBeNull();
  });
});

describe('backup and restore', () => {
  it('states the format, the counts and the indexes in _meta.json', () => {
    expect(backup.meta.formatVersion).toBe(2);
    expect(backup.meta.collections.products.count).toBe(6);
    expect(backup.meta.collections.products.indexes.map(index => index.name)).toContain(
      'section_1_availability_-1_createdAt_-1'
    );
  });

  it('writes nothing without apply', async () => {
    const result = await restoreBackup({ folder: backup.folder, uri: uriFor('dry') });
    expect(result.applied).toBe(false);
    expect(await contents('dry')).toEqual({});
  });

  it('gives back the same bytes, options and indexes', async () => {
    await restoreBackup({ folder: backup.folder, uri: uriFor('restored'), apply: true });

    const source = await contents('source');
    expect(Object.keys(source)).toEqual(
      expect.arrayContaining(['users', 'products', 'ratelimits', 'oddities', 'empty'])
    );
    expect(await contents('restored')).toEqual(source);
  });

  it('gives a copy that answers the app like the original', async () => {
    const original = await askTheApp('source');
    expect(original.listing.products.length).toBeGreaterThan(0);
    expect(original.product._id).toBe(ids.approvedProduct);
    expect(original.seller.schedules.length).toBeGreaterThan(0);
    expect(await askTheApp('restored')).toEqual(original);
  });

  it('restores an old backup with its types and the schemas’ indexes', async () => {
    const folder = await writeLegacyBackup();
    await restoreBackup({ folder, uri: uriFor('from_legacy'), apply: true });

    const source = await contents('source');
    const restored = await contents('from_legacy');
    expect(Object.keys(restored).sort()).toEqual(['products', 'schedules', 'sellers', 'users']);
    for (const name of Object.keys(restored)) {
      expect(restored[name].documents).toEqual(source[name].documents);
      expect(restored[name].indexes.map(index => index.name)).toEqual(
        source[name].indexes.map(index => index.name)
      );
    }
    expect(await askTheApp('from_legacy')).toEqual(await askTheApp('source'));
  });
});

describe('refusals', () => {
  it('refuses a database that is not empty, and leaves it as it was', async () => {
    await client.db('busy').collection('users').insertOne({ name: 'already here' });
    const before = await contents('busy');

    for (const apply of [false, true]) {
      await expect(
        restoreBackup({ folder: backup.folder, uri: uriFor('busy'), apply })
      ).rejects.toThrow(/not empty \(users\)/);
    }
    expect(await contents('busy')).toEqual(before);
  });

  it('counts a collection without documents as not empty', async () => {
    await client.db('hollow').createCollection('anything');
    await expect(
      restoreBackup({ folder: backup.folder, uri: uriFor('hollow'), apply: true })
    ).rejects.toThrow(/not empty/);
  });

  it('refuses the production name even on localhost with the flag', async () => {
    await expect(
      restoreBackup({
        folder: backup.folder,
        uri: uriFor('mercampus_products'),
        targetDb: 'mercampus_products',
        apply: true,
      })
    ).rejects.toThrow(/production database/);
    expect(await contents('mercampus_products')).toEqual({});
  });

  it('says the copy is partial when a write fails halfway', async () => {
    const folder = await mkdtemp(path.join(root, 'broken-'));
    await writeFile(path.join(folder, 'users.json'), '[{"_id":1},{"_id":1}]');
    await writeFile(
      path.join(folder, '_meta.json'),
      JSON.stringify({ formatVersion: 2, collections: { users: { count: 2, indexes: [] } } })
    );
    await expect(
      restoreBackup({ folder, uri: uriFor('partial'), apply: true })
    ).rejects.toThrow(/PARTIAL copy/);
  });
});

describe('the two commands', () => {
  const command = (script, args, env, cwd = root) =>
    run(
      process.execPath,
      [
        '--import',
        new URL('../../scripts/register-alias.mjs', import.meta.url).href,
        path.resolve('scripts', script),
        ...args,
      ],
      { cwd, env: { ...process.env, MONGO_URI: '', RESTORE_MONGO_URI: '', ...env } }
    );

  it('back up, rehearse and restore from the command line', async () => {
    const made = await command('backup-db.mjs', [], { MONGO_URI: uriFor('source') });
    const folder = /folder (\S+)/.exec(made.stdout)[1];
    const env = { RESTORE_MONGO_URI: uriFor('from_cli') };

    const dry = await command('restore-db.mjs', [folder], env);
    expect(dry.stdout).toContain('nothing was written');
    expect(await contents('from_cli')).toEqual({});

    const applied = await command('restore-db.mjs', [folder, '--apply'], env);
    expect(applied.stdout).toContain('restore: done');
    expect(await contents('from_cli')).toEqual(await contents('source'));
  });

  it('ignores MONGO_URI when restoring', async () => {
    await expect(
      command('restore-db.mjs', [backup.folder, '--apply'], { MONGO_URI: uriFor('ignored') })
    ).rejects.toMatchObject({ code: 1, stderr: expect.stringContaining('RESTORE_MONGO_URI is not set') });
    expect(await contents('ignored')).toEqual({});
  });
});
