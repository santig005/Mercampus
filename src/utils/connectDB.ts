import { logger } from '@/lib/logger';
import { connect, MongooseError } from 'mongoose';

import { DatabaseUnavailableError } from '@/lib/database-unavailable';
import { withTimeout } from '@/lib/with-timeout';

// Every model, imported here for the side effect of registering it with
// Mongoose - not used by name below.
//
// Hotfix (2026-09-09): live on the agent/develop preview, GET /marketplace
// and any request to /antojos (including a bare OPTIONS) were intermittently
// throwing `MissingSchemaError: Schema hasn't been registered for model
// "Seller"` from getSellerContextData()'s populate('sellerId'), which the
// root layout calls on every request. ~15-18% of requests failed, not all of
// them - a cold-start-dependent module registration race, not a permanent
// break, which is why it wasn't 100% reproducible.
//
// The codebase had already patched this exact failure mode three times over
// (api/products/route.js, api/products/[id]/route.js, utils/lib/auth.ts),
// each with its own `import { X } from '...'; // eslint-disable-line
// no-unused-vars` - a real side effect (mongoose.model() runs at import time,
// registering the schema) that only protects the one file carrying it. Any
// file that populates a model without its own copy of that import is exposed
// to this bug, and there is no way to grep for the files that are missing
// one - the whole pattern is invisible until it's already broken in
// production. `connectDB()` is the one function every Mongo-touching code
// path already calls before running a query (T-12 and onward), so it is the
// only choke point where "every model is registered" can be guaranteed
// unconditionally instead of file by file. This does not remove the three
// existing defensive imports - they're harmless now, and safer left alone
// while this is fresh - but no new file should ever need to add a fourth.
import '@/utils/models/contactIntentSchema';
import '@/utils/models/orderSchema';
import '@/utils/models/pqrsSchema';
import '@/utils/models/productSchema';
import '@/utils/models/rateLimitSchema';
import '@/utils/models/scheduleSchema';
import '@/utils/models/sellerAuditSchema';
import '@/utils/models/sellerSchema';
import '@/utils/models/userSchema';

const MONGODB_URI = process.env.MONGO_URI;

// The longest a request waits for a database that does not answer. The driver's
// own default is 30 s, and a page that waits that long looks frozen. Still long
// enough for a cold start against Atlas, which takes 1-2 s.
const CONNECT_TIMEOUT_MS = 8000;

// T-223: `opened` only after a connection that worked, and one attempt shared by
// every caller. Mongoose answers a second connect() on the spot while the first
// is still trying, so the old flag was set by a connection that then failed, and
// that server went on believing it was connected after the database came back.
let opened = false;
let opening: Promise<void> | null = null;

async function open(uri: string) {
  const db = await connect(uri, { serverSelectionTimeoutMS: CONNECT_TIMEOUT_MS });
  opened = true;
  logger.debug('Database connected to:', db.connection.db?.databaseName);
}

export async function connectDB() {
  if (opened) {
    logger.debug('Already connected to the database');
    return;
  }

  // The error connect(undefined) already threw, raised here so the type narrows.
  if (MONGODB_URI === undefined) {
    throw new MongooseError(
      'The `uri` parameter to `openUri()` must be a string, got "undefined". ' +
        'Make sure the first parameter to `mongoose.connect()` or ' +
        '`mongoose.createConnection()` is a string.'
    );
  }

  opening ??= open(MONGODB_URI).finally(() => {
    opening = null;
  });

  try {
    // Also bounded here: looking up the address comes before the driver's limit.
    await withTimeout(opening, CONNECT_TIMEOUT_MS, 'database connection');
  } catch (error) {
    throw new DatabaseUnavailableError(error);
  }
}
