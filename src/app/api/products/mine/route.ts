import { NextResponse } from 'next/server';

import { errorResponse } from '@/lib/api-response';
import { getOwnProducts } from '@/server/products/getOwnProducts';

// The answer depends on the session and there is no `req` to read, so say so
// instead of letting the build try to prerender it.
export const dynamic = 'force-dynamic';

// T-166: the signed-in seller's own products, whatever their approval or pause
// state. It takes no seller id, so there is nothing to ask for but your own.
//
// A route and not a Server Component read like getProductForEdit's: the edit
// screen has to be fresh every time it opens, and Next's client router cache
// keeps a server-rendered page for 30 s. Coming back to the list after saving,
// deleting or switching a product would have shown it as it was before.
export async function GET() {
  try {
    return NextResponse.json({ products: await getOwnProducts() }, { status: 200 });
  } catch (error) {
    return errorResponse(error, '[GET /api/products/mine]', { bodyKey: 'message' });
  }
}
