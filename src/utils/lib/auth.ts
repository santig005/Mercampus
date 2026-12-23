import { auth } from '@clerk/nextjs/server';
import { headers } from 'next/headers';

import { logger } from '@/lib/logger';
import { connectDB } from '@/utils/connectDB';
import { AppError } from '@/utils/lib/errors';
import { isClerkAdmin } from '@/utils/lib/isClerkAdmin';
import { Product } from '@/utils/models/productSchema';
import { User } from '@/utils/models/userSchema';
// Not used by name, but the import registers the model with Mongoose:
// getSellerContextData's populate('sellerId') needs it registered, or it
// blows up with MissingSchemaError (same pattern as api/products/route.js).
import { Seller } from '@/utils/models/sellerSchema'; // eslint-disable-line no-unused-vars

/**
 * The user's Clerk id (`user_...`).
 *
 * `auth()` resolves it from the token the request already carries: it makes no
 * network call. This used to be `getEmailFromToken`, which on top of that
 * asked Clerk's Backend API for the whole user just to turn the id into an
 * email, and then looked that email up in Mongo. Email is mutable and is not
 * even unique in this database (T-11), so it was a bad join key; `clerkId`
 * never changes.
 */
export async function getClerkUserId(): Promise<string> {
  const { userId } = await auth();

  if (!userId) {
    throw new AppError('No autenticado.', 401);
  }

  return userId;
}

/**
 * The current session's Mongo `User`, in a single indexed query.
 *
 * It selects `sellerId` directly instead of populating it: `User` already
 * records which seller it belongs to, so checking ownership is comparing two
 * ids.
 */
export async function getAuthenticatedUser() {
  const clerkId = await getClerkUserId();

  await connectDB();
  const user = await User.findOne({ clerkId })
    .select('email role sellerId')
    .lean();

  if (!user) {
    // There is a Clerk session but no user in the database. With the webhook
    // fixed (T-12b) this only happens if its event was lost.
    throw new AppError('No eres usuario registrado.', 403);
  }

  return user;
}

type SellerContextValue = false | 'None' | Record<string, unknown>;

/**
 * Next signals control flow by throwing, and those exceptions must reach Next
 * untouched. They all carry a `digest` string: `DYNAMIC_SERVER_USAGE` (what
 * `headers()` - and therefore `auth()` - throws during prerendering, to tell
 * Next the route is dynamic), `NEXT_REDIRECT`, `NEXT_NOT_FOUND`,
 * `BAILOUT_TO_CLIENT_SIDE_RENDERING`.
 *
 * Swallowing the dynamic one would be worse than the bug T-77 is about: the
 * root layout would prerender cleanly, the pages that depend on it would turn
 * static, and every visitor would be served a cached layout that says "signed
 * out" - permanently, not for one render.
 */
function isNextControlFlowError(error: unknown): boolean {
  return typeof (error as { digest?: unknown } | null | undefined)?.digest === 'string';
}

/**
 * Best-effort address for the T-77 log line.
 *
 * Next hands a Server Component no pathname, and the middleware that would
 * normally set a header for it is exactly what is missing when this fires. So
 * this reads the headers that carry it when they exist: `next-url` on a
 * client-side (RSC) navigation, `x-matched-path` on Vercel, `x-invoke-path` /
 * `x-pathname` if anything upstream sets them, and `referer` as a last
 * resort. Nothing else is read: the request also carries Clerk's session
 * cookie, which must never reach a log.
 */
const PATH_HEADERS = ['next-url', 'x-matched-path', 'x-invoke-path', 'x-pathname', 'referer'];

async function requestAddressForLog(): Promise<{ path: string; pathSource: string }> {
  try {
    const requestHeaders = await headers();

    for (const name of PATH_HEADERS) {
      const value = requestHeaders.get(name);
      if (value) return { path: value, pathSource: name };
    }

    return { path: 'unknown', pathSource: 'none' };
  } catch {
    // headers() needs a request context of its own. If that is gone too there
    // is nothing to report, and reporting must not become a second error.
    return { path: 'unknown', pathSource: 'headers-unavailable' };
  }
}

/**
 * The current session's user and seller, ready to hand to a Client Component
 * (`SellerContext`). Unlike `getAuthenticatedUser()`, this never throws: no
 * session is a valid result (an anonymous visitor), not an error, because
 * this is called from the root layout on every request.
 *
 * It replaces `GET /api/users/user-with-seller/[email]` (T-12d), which had no
 * authentication whatsoever and answered with the User/Seller of any email
 * somebody cared to try. Here the identity comes from the session's `clerkId`
 * (T-12c), never from an email arriving from the client.
 *
 * Returns `false` for "no session" and `'None'` for "there is a session but
 * no seller profile", the same sentinels `SellerContext`'s consumers already
 * expected.
 */
export async function getSellerContextData(): Promise<{
  user: SellerContextValue;
  seller: SellerContextValue;
}> {
  let userId: string | null = null;

  try {
    ({ userId } = await auth());
  } catch (error) {
    if (isNextControlFlowError(error)) throw error;

    // T-77: some requests reach this layout without Clerk having decorated
    // them, and `auth()` throws "Clerk: auth() was called but Clerk can't
    // detect usage of clerkMiddleware()". It happens 36 times per CI
    // `lighthouse` run - 6 on each of its 6 budgeted URLs - and the error
    // itself names no URL, which is what has kept the cause hidden. Why it
    // happens is still open (see the ROADMAP entry); what this does is stop
    // it from taking the root layout down, by degrading to the same "no
    // session" result an anonymous visitor already gets, and leave an
    // address behind so the next occurrence can be placed.
    logger.warn('getSellerContextData: auth() threw, rendering as signed out', {
      ...(await requestAddressForLog()),
      // First line only: Clerk's message is a six-line troubleshooting note
      // and the first line is what identifies it.
      error: (error instanceof Error ? error.message : String(error)).split('\n')[0],
    });

    return { user: false, seller: false };
  }

  if (!userId) {
    return { user: false, seller: false };
  }

  await connectDB();
  const user = await User.findOne({ clerkId: userId }).populate('sellerId').lean();
  if (!user) {
    // There is a Clerk session but no user in the database (a lost webhook
    // event, see T-12b). Treated the same as "no session": there is nothing
    // to show SellerContext.
    return { user: false, seller: false };
  }

  const { sellerId, ...rest } = user;
  const seller: SellerContextValue = sellerId
    ? JSON.parse(JSON.stringify(sellerId))
    : 'None';

  // JSON.parse(JSON.stringify(...)) rather than passing the Mongoose object
  // as-is: it crosses the Server -> Client Component boundary, and a Mongoose
  // ObjectId/Date is not a plain object React can serialise.
  return { user: JSON.parse(JSON.stringify(rest)), seller };
}

/**
 * Checks that the authenticated user owns the product. Returns the product's
 * sellerId.
 */
export const verifyOwnershipAndGetSellerId = async (productId: string) => {
  const user = await getAuthenticatedUser();

  if (!user.sellerId) {
    throw new AppError('No eres vendedor registrado.', 403);
  }

  const product = await Product.findById(productId).select('sellerId').lean();
  if (!product) {
    throw new AppError('Producto no encontrado.', 404);
  }

  const prodSellerId = product.sellerId?.toString();
  if (prodSellerId !== user.sellerId.toString()) {
    throw new AppError('No tienes permiso para modificar este producto.', 403);
  }

  return prodSellerId;
};

/**
 * Checks that the authenticated user owns the given seller, or is an admin.
 * Returns the user.
 *
 * T-104: admin-ness is read from Clerk, not from Mongo's `user.role`. This is
 * the gate on approving and rejecting a seller, and it is the *only* one:
 * `PUT /api/sellers/[id]` does not match the middleware's `/api/(.*)/admin(.*)`
 * pattern, so the one place that already checked Clerk correctly never runs
 * here. Reading Mongo meant a person with two `User` documents - one per Clerk
 * instance, which the webhook creates unprompted (T-12h) - was authorised by
 * whichever document the session's `clerkId` happened to resolve to, and was
 * refused with a 403 on their own admin panel.
 */
export const verifySellerId = async (sellerId: string) => {
  const user = await getAuthenticatedUser();
  const isOwner = user.sellerId?.toString() === sellerId;

  // Ownership first, and Clerk only if that fails: comparing two ids the User
  // document already carries costs nothing and covers the common case (a
  // seller editing their own profile), while isClerkAdmin() is a roundtrip to
  // Clerk's Backend API. So the request that pays for it is the rarer one: an
  // admin acting on somebody else's seller.
  if (!isOwner) {
    const isAdmin = await isClerkAdmin(await getClerkUserId());

    if (!isAdmin) {
      throw new AppError('No autorizado para este vendedor.', 403);
    }
  }

  return user;
};

/**
 * Whether the current session may see a seller the public may not: their owner
 * or an admin. `false` for everyone else, signed out included - for a public
 * read that shows more to those two, where "no" is an answer and not an error.
 *
 * T-166. Not verifySellerId() behind a try/catch: that one needs a Mongo `User`
 * even for an admin, and approving a seller does not (PATCH
 * /api/sellers/admin/[id] asks Clerk alone). An admin without that document
 * could approve a seller whose products looked empty to them.
 */
export const isSellerOwnerOrAdmin = async (sellerId: string): Promise<boolean> => {
  const { userId: clerkId } = await auth();
  if (!clerkId) return false;

  await connectDB();
  const user = await User.findOne({ clerkId }).select('sellerId').lean();
  if (user?.sellerId?.toString() === sellerId) return true;

  // Clerk last, as in verifySellerId(): it is a roundtrip.
  return isClerkAdmin(clerkId);
};

/**
 * Variant for the routes that identify the seller by email instead of by id.
 * No admin exception, same as before.
 */
export const verifySellerEmail = async (sellerEmail: string) => {
  const user = await getAuthenticatedUser();

  if (user.email !== sellerEmail) {
    throw new AppError('No tienes permiso para modificar este vendedor.', 403);
  }

  return user;
};
