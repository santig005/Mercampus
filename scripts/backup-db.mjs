/**
 * Backup of whichever database `MONGO_URI` points at.
 *
 *   npm run backup:db
 *
 * Read-only. It writes `backups/<date>/`, which is in `.gitignore` because
 * this is real people's data and must not end up in the repository: one EJSON
 * file per collection, plus `_meta.json` with counts and indexes.
 *
 * To restore one: docs/runbooks/restore-database.md. It prints the host and
 * the database name, never the URI: that carries a username and password.
 */
import { backupDatabase } from './lib/db-backup.mjs';

try {
  const uri = process.env.MONGO_URI;
  if (!uri) throw new Error('MONGO_URI is not set.');
  await backupDatabase({ uri, log: console.log });
  console.log('\nbackup: done.');
} catch (error) {
  console.error(`backup: ${error.message}`);
  process.exitCode = 1;
}
