/**
 * What the browser gets to know about a failed page: in production Next replaces
 * the message of a server error, but keeps a `digest` that was already there.
 */
export const DATABASE_UNAVAILABLE = 'DATABASE_UNAVAILABLE';

/** The database could not be reached. `cause` stays on the server. */
export class DatabaseUnavailableError extends Error {
  readonly digest = DATABASE_UNAVAILABLE;

  constructor(cause: unknown) {
    const reason = cause instanceof Error ? cause.message : String(cause);
    super(`Database unavailable: ${reason}`, { cause });
    this.name = 'DatabaseUnavailableError';
  }
}

const CONNECTION_ERRORS = new Set([
  'MongoServerSelectionError',
  'MongooseServerSelectionError',
  'MongoNetworkError',
  'MongoNetworkTimeoutError',
]);

/**
 * Whether a query failed because the database went away after the connection was
 * open. Mongoose's own wait has no class of its own, only this message.
 */
export const lostDatabase = (error: unknown): boolean =>
  error instanceof Error &&
  (CONNECTION_ERRORS.has(error.name) || /buffering timed out/.test(error.message));
