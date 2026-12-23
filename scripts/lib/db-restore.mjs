import { readFile } from 'node:fs/promises';
import path from 'node:path';

import { collectionFile, FORMAT_VERSION } from './db-backup.mjs';
import { EJSON, openTarget } from './db-target.mjs';
import { reviveLegacyDocuments, schemaIndexes } from './legacy-backup.mjs';

// Lower case. Add the new name if production ever moves to another database.
const PRODUCTION_DATABASES = ['mercampus_products'];

/** The restore said no before writing anything. */
export class RestoreRefused extends Error {}

const refuse = message => {
  throw new RestoreRefused(message);
};

/** Everything that can be decided from the URI alone, before connecting. */
export function checkTarget(uri, confirmedDatabase) {
  if (!uri) refuse('RESTORE_MONGO_URI is not set. MONGO_URI is never used here, on purpose.');
  const target = openTarget(uri, {
    // Whatever the URI says: a write nobody confirmed would not be a restore.
    writeConcern: { w: 'majority' },
    readPreference: 'primary',
    serverSelectionTimeoutMS: 10_000,
  });
  const { database, host, isLocal } = target;

  if (PRODUCTION_DATABASES.includes(database.toLowerCase())) {
    refuse(
      `"${database}" is the production database. This script never writes to it, ` +
        'and no flag changes that.'
    );
  }
  // The driver falls back to `test` when the URI names no database.
  if (database === 'test' && !/\/test(\?|$)/.test(uri)) {
    refuse('RESTORE_MONGO_URI names no database. Add one after the host: .../mercampus_restore');
  }
  if (confirmedDatabase !== undefined && confirmedDatabase !== database) {
    refuse(`--target-db says "${confirmedDatabase}" but RESTORE_MONGO_URI points at "${database}".`);
  }
  if (!isLocal && confirmedDatabase === undefined) {
    refuse(
      `${host} is not localhost. If "${database}" there really is where the copy goes, ` +
        `repeat the command with --target-db=${database}`
    );
  }
  return target;
}

async function readJson(file, parse) {
  let text;
  try {
    text = await readFile(file, 'utf8');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    return refuse(`${file} does not exist: the folder is wrong or the backup did not finish.`);
  }
  try {
    return parse(text);
  } catch {
    return refuse(`${file} is not valid JSON: it is damaged or cut short.`);
  }
}

const explainDoubts = doubts =>
  [
    'This is an old backup, which kept ObjectIds and dates as plain text, and the',
    'schemas do not say what these fields were:',
    ...doubts.map(({ field, looksLike, count }) =>
      looksLike === 'other'
        ? `  ${field}: ${count} value(s) of a type the old format did not keep; not recoverable`
        : `  ${field}: ${count} value(s) that look like ${looksLike}  ->  --type=${field}=${looksLike}  (or =string)`
    ),
    'Nothing was written. Add the flag for each field you are sure about; the',
    'runbook (docs/runbooks/restore-database.md) lists the fields known from history.',
  ].join('\n');

/** Reads and checks a whole folder. No database involved. */
export async function readBackup(folder, types = {}) {
  const meta = await readJson(path.join(folder, '_meta.json'), text => EJSON.parse(text));
  const version = meta.formatVersion ?? 1;
  const isLegacy = version === 1;
  if (!isLegacy && version !== FORMAT_VERSION) {
    refuse(`The backup is format version ${version}; this script reads 1 and ${FORMAT_VERSION}.`);
  }
  const summary = isLegacy
    ? meta.resumen && Object.entries(meta.resumen).map(([name, count]) => [name, { count }])
    : meta.collections && Object.entries(meta.collections);
  if (!summary) refuse(`${folder} is not a database backup (an ImageKit one, perhaps?).`);
  if (!isLegacy && Object.keys(types).length > 0) {
    refuse('--type is only for old backups; this one already keeps every type.');
  }

  const collections = [];
  const doubts = [];
  for (const [name, { count, options, indexes }] of summary) {
    const file = collectionFile(folder, name);
    let documents = await readJson(file, text =>
      isLegacy ? JSON.parse(text) : EJSON.parse(text, { relaxed: false })
    );
    if (!Array.isArray(documents) || documents.length !== count) {
      refuse(`${file} does not hold the ${count} document(s) _meta.json announces.`);
    }
    if (isLegacy) {
      const revived = reviveLegacyDocuments(name, documents, types);
      documents = revived.documents;
      doubts.push(...revived.doubts);
    }
    collections.push({
      name,
      count,
      documents,
      options: options ?? {},
      indexes: (isLegacy ? schemaIndexes(name) : indexes).filter(index => index.name !== '_id_'),
    });
  }
  if (doubts.length > 0) refuse(explainDoubts(doubts));

  return { version, isLegacy, source: `${meta.host}/${meta.database}`, collections };
}

async function writeCollection(db, { name, count, documents, options, indexes }) {
  // Fails if the collection appeared since the emptiness check.
  const collection = await db.createCollection(name, options);
  if (documents.length > 0) await collection.insertMany(documents);

  // Counted before the indexes exist: a TTL index (ratelimits) makes Mongo
  // delete expired documents, and that would look like a failed restore.
  const restored = await collection.countDocuments();
  if (restored !== count) {
    throw new Error(`${name}: ${restored} document(s) restored, ${count} expected.`);
  }

  if (indexes.length > 0) {
    // The raw command takes every option the server reported, known to the
    // driver or not. `ns` is what servers before 4.4 add and new ones reject.
    await db.command({
      createIndexes: name,
      indexes: indexes.map(({ ns: _ns, ...index }) => index),
    });
  }
  const present = new Set((await collection.indexes()).map(index => index.name));
  const missing = indexes.filter(index => !present.has(index.name)).map(index => index.name);
  if (missing.length > 0) throw new Error(`${name}: missing indexes ${missing.join(', ')}.`);
}

/**
 * Restores a backup folder into an empty database. Without `apply` it does all
 * the checks, connection included, and writes nothing. It never drops, deletes
 * or overwrites, so a restore that fails halfway leaves what it had written.
 */
export async function restoreBackup({
  folder,
  uri,
  targetDb,
  types,
  apply = false,
  log = () => {},
}) {
  const { client, host, database } = checkTarget(uri, targetDb);
  const backup = await readBackup(folder, types);

  log(`restore: from ${folder} (format ${backup.version}, taken from ${backup.source})`);
  log(`restore: into ${host}/${database}`);
  if (backup.isLegacy) {
    log('restore: old format, so the indexes are the ones the app declares today.');
  }

  try {
    await client.connect();
    const db = client.db();
    const existing = await db.listCollections({}, { nameOnly: true }).toArray();
    if (existing.length > 0) {
      refuse(
        `"${database}" is not empty (${existing.map(({ name }) => name).join(', ')}). ` +
          'Use a new database name; this script never deletes or overwrites.'
      );
    }

    for (const collection of backup.collections) {
      if (apply) {
        try {
          await writeCollection(db, collection);
        } catch (error) {
          throw new Error(
            `Stopped at "${collection.name}": ${error.message}\n` +
              `"${database}" now holds a PARTIAL copy: do not use it. Fix the cause and ` +
              'restore into a new database name.',
            { cause: error }
          );
        }
      }
      const { name, count, indexes } = collection;
      log(`  ${apply ? 'ok  ' : 'plan'} ${String(count).padStart(6)}  ${name} (+${indexes.length} indexes)`);
    }
  } finally {
    await client.close();
  }
  return { applied: apply, host, database, collections: backup.collections.length };
}
