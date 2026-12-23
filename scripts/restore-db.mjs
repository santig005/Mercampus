/**
 * Restores one folder made by backup-db.mjs into an EMPTY database.
 * Read docs/runbooks/restore-database.md first.
 *
 *   npm run restore:db -- backups/<date>            dry run: checks, writes nothing
 *   npm run restore:db -- backups/<date> --apply    restores
 *
 *   --target-db=<name>              required when the target is not localhost
 *   --type=<collection.field>=<t>   old backups only: objectid, date or string
 *
 * The target comes from RESTORE_MONGO_URI, never from MONGO_URI.
 */
import { parseArgs } from 'node:util';

import { restoreBackup } from './lib/db-restore.mjs';
import { LEGACY_TYPES } from './lib/legacy-backup.mjs';

function readArguments() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      apply: { type: 'boolean', default: false },
      'target-db': { type: 'string' },
      type: { type: 'string', multiple: true, default: [] },
    },
  });
  if (positionals.length !== 1) throw new Error('Give exactly one backup folder.');
  const types = Object.fromEntries(
    values.type.map(entry => {
      const [field, type] = entry.split('=');
      if (!field.includes('.') || !LEGACY_TYPES.includes(type)) {
        throw new Error(`--type=${entry}: expected collection.field=${LEGACY_TYPES.join('|')}`);
      }
      return [field, type];
    })
  );
  return { folder: positionals[0], apply: values.apply, targetDb: values['target-db'], types };
}

try {
  const { applied } = await restoreBackup({
    ...readArguments(),
    uri: process.env.RESTORE_MONGO_URI,
    log: console.log,
  });
  console.log(
    applied
      ? '\nrestore: done. Every collection has the documents and indexes expected.'
      : '\nrestore: dry run, nothing was written. Add --apply to restore.'
  );
} catch (error) {
  console.error(`restore: ${error.message}`);
  process.exitCode = 1;
}
