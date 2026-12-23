import { connectDB } from '@/utils/connectDB';
import { NextResponse } from 'next/server';
import { auth } from '@clerk/nextjs/server';
import { Product } from '@/utils/models/productSchema';
import { User } from '@/utils/models/userSchema';
import { createProductSchema, productQuerySchema } from '@/lib/validators/product';
import { errorResponse, invalidPayload } from '@/lib/api-response';
import { listProducts } from '@/server/products/listProducts';
import { enforceRateLimit } from '@/server/rate-limit/rateLimit';

export async function GET(req: Request) {
  const url = new URL(req.url);
  const parsedQuery = productQuerySchema.safeParse(
    Object.fromEntries(url.searchParams)
  );
  if (!parsedQuery.success) {
    return invalidPayload(parsedQuery.error);
  }

  try {
    await connectDB();

    return NextResponse.json(await listProducts(parsedQuery.data), { status: 200 });
  } catch (error) {
    return errorResponse(error, 'GET /api/products', { bodyKey: 'message' });
  }
}

export async function POST(req: Request) {
  const limited = await enforceRateLimit(req, 'productWrite', {
    bodyKey: 'message',
  });
  if (limited) return limited;

  try {
    await connectDB();
    // This used to be `if (clerkUser) { ... }` with no `else`: a request
    // without a session left the handler returning no Response at all, so it
    // produced a framework error rather than a 401. And `user._id` on a user
    // that didn't exist in Mongo blew up with a TypeError.
    const { userId: clerkId } = await auth();
    if (!clerkId) {
      return NextResponse.json({ message: 'No autenticado.' }, { status: 401 });
    }

    // The User already records which seller it belongs to: looking the
    // Seller up by userId separately is redundant.
    const user = await User.findOne({ clerkId }).select('sellerId').lean();
    if (!user?.sellerId) {
      return NextResponse.json(
        { message: 'El usuario no es un vendedor' },
        { status: 403 }
      );
    }

    const parsed = createProductSchema.safeParse(await req.json());
    if (!parsed.success) {
      return invalidPayload(parsed.error);
    }

    // sellerId comes from the session, never from the body: the schema drops
    // whatever it doesn't declare, so the client can't sneak it in.
    const newProduct = new Product({
      ...parsed.data,
      sellerId: user.sellerId,
    });
    await newProduct.save();

    return NextResponse.json(
      { message: 'Product created successfully' },
      { status: 201 }
    );
  } catch (error) {
    // T-141 (batch 2): used to answer `{ message: 'Error creating product',
    // error: error.message }`, echoing the driver's/Mongoose's raw text. The
    // add-product page reads `errorData.message` into the error dialog it
    // already renders for the 400 case (see tests/e2e/signed-in/
    // product-add-errors.spec.js); this only changes what that text says on
    // a 500 (now the generic Spanish string errorResponse() always uses,
    // replacing the old hardcoded English one) - same box, same classes, no
    // color/theme/layout change, so no new screenshot is added for it.
    return errorResponse(error, 'POST /api/products', { bodyKey: 'message' });
  }
}
