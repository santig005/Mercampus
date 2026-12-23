import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { EJSON, openTarget } from './db-target.mjs';

/**
 * 1 (no `formatVersion` in `_meta.json`): JSON.stringify, no indexes.
 * 2: canonical EJSON, with each collection's options and indexes.
 */
export const FORMAT_VERSION = 2;

export const collectionFile = (folder, name) =>
  path.join(folder, `${encodeURIComponent(name)}.json`);

// 'wx': two names that end up as the same file must fail, not overwrite.
const write = (file, text) => writeFile(file, text, { encoding: 'utf8', flag: 'wx' });

/** Read-only against the database. Writes `<root>/<date>/` and returns it. */
export async function backupDatabase({ uri, root = 'backups', log = () => {} }) {
  const { client, host, database } = openTarget(uri);
  const createdAt = new Date().toISOString();
  const folder = path.join(root, createdAt.replace(/[:.]/g, '-'));

  log(`backup: source ${host}/${database}`);
  log(`backup: folder ${folder}`);

  try {
    await client.connect();
    const db = client.db();
    const found = await db.listCollections().toArray();
    await mkdir(folder, { recursive: true });

    const collections = {};
    const skipped = [];
    for (const { name, type, options } of found) {
      if (type !== 'collection' || name.startsWith('system.')) {
        skipped.push(name);
        log(`  skipped ${name}: not an ordinary collection`);
        continue;
      }
      const collection = db.collection(name);
      // Without these two the driver turns Double, Int32 and Long into plain
      // numbers, and the original type is lost.
      const documents = await collection
        .find({}, { promoteValues: false, bsonRegExp: true })
        .toArray();
      const indexes = await collection.indexes();
      await write(
        collectionFile(folder, name),
        EJSON.stringify(documents, undefined, 2, { relaxed: false })
      );
      collections[name] = { count: documents.length, options, indexes };
      log(`  ${String(documents.length).padStart(6)}  ${name} (${indexes.length} indexes)`);
    }

    // Last on purpose: a folder without it is a backup that did not finish.
    const meta = { formatVersion: FORMAT_VERSION, host, database, createdAt, collections, skipped };
    await write(path.join(folder, '_meta.json'), EJSON.stringify(meta, undefined, 2));
    return { folder, meta };
  } finally {
    await client.close();
  }
}
