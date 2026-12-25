import { connectDB } from '@/utils/connectDB';
import { after, NextResponse } from 'next/server';
import { AppError } from '@/utils/lib/errors';
import { productIdSchema, updateProductSchema } from '@/lib/validators/product';
import { errorResponse, invalidPayload } from '@/lib/api-response';
import { enforceRateLimit } from '@/server/rate-limit/rateLimit';
import { deleteLeftoverImages } from '@/server/images/imageFiles';
import { getPublicProduct } from '@/server/products/getPublicProduct';
import { getClerkUserId, verifyOwnershipAndGetSellerId } from '@/utils/lib/auth';
import { Product } from '@/utils/models/productSchema';

const notFound = () =>
  NextResponse.json({ message: 'Product not found' }, { status: 404 });

// The public product detail, for the modal stack's cold load (?producto=). The
// product pages make the same read on the server (T-31b), and the seller's edit
// screen has its own (T-97), because it needs products the public is not shown.
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  // T-97 (audit finding F29): a malformed id went straight to Mongoose and
  // came back as a 500 carrying the CastError - internal model name included -
  // in the response body. Validated here, before connecting, like every other
  // param in this app.
  const parsedId = productIdSchema.safeParse((await params).id);
  if (!parsedId.success) {
    return invalidPayload(parsedId.error);
  }

  try {
    await connectDB();

    const product = await getPublicProduct(parsedId.data);
    if (!product) {
      return notFound();
    }

    return NextResponse.json(product, { status: 200 });
  } catch (error) {
    // errorResponse never returns a 500's message to the client, which is the
    // other half of F29: the body used to carry the driver's text verbatim.
    return errorResponse(error, 'GET /api/products/:id', { bodyKey: 'message' });
  }
}

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const limited = await enforceRateLimit(req, 'productWrite');
  if (limited) return limited;

  // T-97: F29 named the GET, but the same malformed id reached Mongoose
  // through verifyOwnershipAndGetSellerId() here and in the DELETE, and came
  // back as a 500 with the CastError in the body. One validation, three
  // handlers.
  const parsedId = productIdSchema.safeParse((await params).id);
  if (!parsedId.success) {
    return invalidPayload(parsedId.error);
  }

  try {
    await connectDB();

    // Identity and ownership before touching anything. They throw AppError
    // with its status: 401 without a session, 403 if the product belongs to
    // another seller.
    await verifyOwnershipAndGetSellerId(parsedId.data);

    const parsed = updateProductSchema.safeParse(await req.json());
    if (!parsed.success) {
      return invalidPayload(parsed.error);
    }

    const updated = await Product.findByIdAndUpdate(parsedId.data, parsed.data, {
      new: true,
    });
    if (!updated) {
      return NextResponse.json(
        { message: "Producto no encontrado al actualizar." },
        { status: 404 }
      );
    }
    return NextResponse.json(updated, { status: 200 });
  } catch (err) {
    // Same reason as the GET: an AppError's 401/403/404 message is meant for
    // the client, an unexpected error's is not.
    return errorResponse(err, 'PUT /api/products/:id');
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const limited = await enforceRateLimit(req, 'productWrite');
  if (limited) return limited;

  const parsedId = productIdSchema.safeParse((await params).id);
  if (!parsedId.success) {
    return invalidPayload(parsedId.error);
  }

  try {
    await connectDB();

    await verifyOwnershipAndGetSellerId(parsedId.data);

    const deleted = await Product.findByIdAndDelete(parsedId.data);
    if (!deleted) {
      throw new AppError("Producto no encontrado al eliminar.", 404);
    }

    // T-82: after the answer, so the seller does not wait for ImageKit.
    const clerkId = await getClerkUserId();
    after(() => deleteLeftoverImages(clerkId, deleted.images));

    return NextResponse.json({ message: "Producto eliminado" }, { status: 200 });
  } catch (err) {
    return errorResponse(err, 'DELETE /api/products/:id');
  }
}