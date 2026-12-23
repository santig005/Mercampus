import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import mongoose from 'mongoose';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { checkTarget, readBackup, RestoreRefused } from '../../scripts/lib/db-restore.mjs';
import { EJSON, openTarget } from '../../scripts/lib/db-target.mjs';

const ID = '64b7f1c2a1b2c3d4e5f60718';
const DATE = '2026-09-13T10:00:00.000Z';

let folder;

beforeEach(async () => {
  folder = await mkdtemp(path.join(tmpdir(), 'restore-db-'));
});
afterEach(async () => {
  await rm(folder, { recursive: true, force: true });
});

const put = (name, value) =>
  writeFile(path.join(folder, name), typeof value === 'string' ? value : JSON.stringify(value));

/** A backup folder as the script wrote them before T-157a. */
const putLegacy = async collections => {
  const resumen = {};
  for (const [name, documents] of Object.entries(collections)) {
    await put(`${name}.json`, documents);
    resumen[name] = documents.length;
  }
  await put('_meta.json', { host: 'h', database: 'd', fecha: DATE, resumen });
};

describe('restore target', () => {
  const PRODUCTION = [
    'mongodb://localhost/mercampus_products',
    'mongodb+srv://u:p@cluster.example.net/mercampus_products?retryWrites=true',
    'mongodb://localhost/mercampus%5Fproducts',
    'mongodb://localhost/Mercampus_Products',
  ];
  it.each(PRODUCTION)('always refuses the production database: %s', uri => {
    expect(() => checkTarget(uri, undefined)).toThrow(/production database/);
    expect(() => checkTarget(uri, 'mercampus_products')).toThrow(/production database/);
  });

  it('refuses without RESTORE_MONGO_URI', () => {
    expect(() => checkTarget(undefined)).toThrow(/RESTORE_MONGO_URI is not set/);
  });

  it('accepts localhost without a flag', () => {
    expect(checkTarget('mongodb://localhost:27017/copy').database).toBe('copy');
    expect(checkTarget('mongodb://127.0.0.1/copy').isLocal).toBe(true);
    expect(checkTarget('mongodb://[::1]/copy').isLocal).toBe(true);
  });

  it.each([
    'mongodb+srv://u:p@cluster.example.net/copy',
    'mongodb://localhost.example.net/copy',
    'mongodb://localhost:27017,db.example.net:27017/copy',
  ])('needs the exact database name when the host is not local: %s', uri => {
    expect(() => checkTarget(uri)).toThrow(/--target-db=copy/);
    expect(() => checkTarget(uri, 'other')).toThrow(/points at "copy"/);
    expect(checkTarget(uri, 'copy').database).toBe('copy');
  });

  it('refuses a URI that names no database', () => {
    expect(() => checkTarget('mongodb://localhost:27017')).toThrow(/names no database/);
    expect(() => checkTarget('mongodb://localhost:27017/?w=1')).toThrow(/names no database/);
    expect(checkTarget('mongodb://localhost:27017/test').database).toBe('test');
  });

  it('never repeats the URI when it cannot be parsed', () => {
    for (const uri of ['mongodb://user:hunter2%zz@host/x', 'mongodb://user:hunter2@/x', 'hunter2']) {
      let message = '';
      try {
        openTarget(uri);
      } catch (error) {
        message = error.message;
      }
      expect(message).toMatch(/not valid/);
      expect(message).not.toContain('hunter2');
    }
  });
});

describe('reading a backup folder', () => {
  it('keeps every type of a version 2 backup', async () => {
    const { ObjectId, Double, Int32, Long, Decimal128, Binary } = mongoose.mongo.BSON;
    const document = {
      _id: new ObjectId(ID),
      at: new Date(DATE),
      double: new Double(5),
      int: new Int32(5),
      long: Long.fromString('9007199254740993'),
      decimal: Decimal128.fromString('1.10'),
      binary: new Binary(Buffer.from('abc')),
      looksLikeAnId: ID,
    };
    await put('things.json', EJSON.stringify([document], undefined, 2, { relaxed: false }));
    await put('_meta.json', {
      formatVersion: 2,
      collections: { things: { count: 1, options: {}, indexes: [{ key: { _id: 1 }, name: '_id_' }] } },
    });

    const { collections } = await readBackup(folder);
    expect(collections[0].documents).toEqual([document]);
    expect(collections[0].documents[0].double._bsontype).toBe('Double');
    expect(collections[0].indexes).toEqual([]);
  });

  it('gives an old backup its types back from the schemas, nested ones too', async () => {
    await putLegacy({
      orders: [
        {
          _id: ID,
          buyerId: ID,
          lineItems: [{ productId: ID, name: 'Arepa', price: 6000, quantity: 1 }],
          history: [{ status: 'pending', at: DATE }],
          createdAt: DATE,
          __v: 0,
        },
      ],
      sellers: [{ _id: ID, businessName: 'Arepas', userId: ID, availabilityOverrideUntil: null }],
    });

    const { collections } = await readBackup(folder);
    const [order] = collections[0].documents;
    const id = new mongoose.Types.ObjectId(ID);
    expect(order).toEqual({
      _id: id,
      buyerId: id,
      lineItems: [{ productId: id, name: 'Arepa', price: 6000, quantity: 1 }],
      history: [{ status: 'pending', at: new Date(DATE) }],
      createdAt: new Date(DATE),
      __v: 0,
    });
    expect(collections[1].documents[0]).toMatchObject({
      userId: id,
      businessName: 'Arepas',
      availabilityOverrideUntil: null,
    });
    expect(collections[0].indexes.map(index => index.name)).toEqual(['buyerId_1', 'sellerId_1']);
  });

  it('refuses an old backup when a field cannot be known, without showing values', async () => {
    await putLegacy({
      // An ObjectId in earlier versions of the schema, a String today.
      schedules: [{ _id: ID, sellerId: ID, startTime: ID, endTime: '16:00', day: 1 }],
      // No model left.
      days: [{ _id: ID, name: 'Lunes' }],
      products: [{ _id: ID, removedAt: DATE }],
    });

    const error = await readBackup(folder).catch(caught => caught);
    expect(error).toBeInstanceOf(RestoreRefused);
    expect(error.message).toContain('--type=schedules.startTime=objectid');
    expect(error.message).toContain('--type=days._id=objectid');
    expect(error.message).toContain('--type=products.removedAt=date');
    expect(error.message).not.toContain('sellerId');
    expect(error.message).not.toContain(ID);

    const { collections } = await readBackup(folder, {
      'schedules.startTime': 'string',
      'days._id': 'objectid',
      'products.removedAt': 'date',
    });
    expect(collections[0].documents[0].startTime).toBe(ID);
    expect(collections[1].documents[0]._id).toEqual(new mongoose.Types.ObjectId(ID));
    expect(collections[2].documents[0].removedAt).toEqual(new Date(DATE));
  });

  it('does not let an answer convert text of another shape, or recover a lost type', async () => {
    await putLegacy({ days: [{ _id: ID, amount: { $numberDecimal: '1.10' } }] });
    const error = await readBackup(folder, { 'days._id': 'date', 'days.amount': 'string' }).catch(
      caught => caught
    );
    expect(error.message).toContain('days._id: 1');
    expect(error.message).toMatch(/days\.amount: 1 .*not recoverable/);
  });

  it('refuses a folder that is incomplete, damaged or not a database backup', async () => {
    await expect(readBackup(folder)).rejects.toThrow(/did not finish/);

    await putLegacy({ users: [] });
    await put('users.json', '[{"_id":');
    await expect(readBackup(folder)).rejects.toThrow(/damaged/);

    await put('users.json', [{ _id: ID }]);
    await expect(readBackup(folder)).rejects.toThrow(/does not hold the 0 document/);

    await rm(path.join(folder, 'users.json'));
    await expect(readBackup(folder)).rejects.toThrow(/does not exist/);

    await put('_meta.json', { formatVersion: 3, collections: {} });
    await expect(readBackup(folder)).rejects.toThrow(/format version 3/);

    await put('_meta.json', { total: 365 });
    await expect(readBackup(folder)).rejects.toThrow(/not a database backup/);

    await put('_meta.json', { formatVersion: 2, collections: {} });
    await expect(readBackup(folder, { 'a.b': 'date' })).rejects.toThrow(/only for old backups/);
  });
});
