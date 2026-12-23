import mongoose from 'mongoose';

// The driver mongoose itself uses. The top-level `mongodb` and `bson` in
// node_modules are other major versions, and mixing them breaks BSON types.
const { BSON, MongoClient } = mongoose.mongo;

export const { EJSON } = BSON;

/**
 * Opens nothing: the client only connects when asked to. The host and the
 * database come from the driver's own parsing, so what a guard checks is what
 * will really be used.
 */
export function openTarget(uri, options) {
  let client;
  try {
    client = new MongoClient(uri, options);
  } catch {
    // The driver's error quotes the whole URI, password included.
    throw new Error('The connection string is not valid (not shown: it can carry a password).');
  }
  const { srvHost, hosts, dbName } = client.options;
  return {
    client,
    database: dbName,
    host: srvHost ?? hosts.map(String).join(','),
    isLocal:
      !srvHost && hosts.every(({ host }) => ['localhost', '127.0.0.1', '::1'].includes(host)),
  };
}
