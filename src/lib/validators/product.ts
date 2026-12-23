import { z } from 'zod';

import { antojosCategories } from '@/utils/resources/categories';
import { marketplaceCategories } from '@/utils/resources/marketplaceCategories';
import { toPesos } from '@/lib/price';

const SECTIONS = ['antojos', 'marketplace'] as const;

const objectIdRegex = /^[a-f\d]{24}$/i;

// The `[id]` segment of a product route, validated before it reaches Mongoose.
//
// T-97 (audit finding F29): `GET /api/products/not-an-id` answered **500**
// with the driver's own text in the body - `Cast to ObjectId failed for value
// "not-an-id" (type string) at path "_id" for model "Product"` - handing the
// client the internal model name and the field it is keyed by. A malformed id
// is invalid input, so it belongs in the same place as every other param: a
// Zod schema at the edge, answered with a 400.
//
// Declared up here, not next to the cursor schemas that also use the regex:
// these are `const`, so the regex has to be initialised before the schemas
// below close over it.
export const productIdSchema = z
  .string()
  .regex(objectIdRegex, 'El id del producto no es válido');

const categoriesFor = (section: (typeof SECTIONS)[number]) =>
  section === 'marketplace' ? marketplaceCategories : antojosCategories;

// By default Zod drops keys that are not declared, which is exactly what is
// needed here: `new Product(body)` accepted any field from the client,
// sellerId included. sellerId is deliberately not declared - the server sets
// it from the session.
// T-115. The add and edit forms send the price as the string their text input
// holds, so a bare `z.number()` answered 400 to every product created from the
// UI since T-13 put Zod on this edge. Not `z.coerce.number()`: in Colombia
// "5.000" means five thousand, and coercion would store it as five. toPesos
// reads the local format and turns anything ambiguous into NaN, which fails
// here with a message naming the field - same approach as the seller's phone.
const priceField = z
  .union([z.string(), z.number()])
  .transform(toPesos)
  .pipe(
    z
      .number({ error: 'El precio debe ser un número de pesos, como 5000 o 5.000' })
      .int('El precio debe ser un entero')
      .nonnegative('El precio no puede ser negativo')
  );

const productFields = {
  name: z.string().trim().min(1, 'El nombre es obligatorio').max(120, 'El nombre no puede superar 120 caracteres'),
  price: priceField,
  description: z
    .string()
    .trim()
    .min(1, 'La descripción es obligatoria')
    .max(2000, 'La descripción no puede superar 2000 caracteres'),
  images: z
    .array(z.string().url('Cada imagen debe ser una URL'), {
      error: 'Agrega al menos una foto',
    })
    .min(1, 'Agrega al menos una foto'),
  section: z.enum(SECTIONS).default('antojos'),
  category: z.array(z.string()).min(1, 'Indica al menos una categoría'),
  availability: z.boolean().optional(),
  stock: z.boolean().optional(),
};

// The category/section coherence is validated by the Mongoose schema too. It
// is repeated here to return a 400 naming the field instead of a 500 on save;
// both read the same lists, so they cannot drift apart.
const checkCategoriesMatchSection = (
  data: { section: (typeof SECTIONS)[number]; category: string[] },
  ctx: z.RefinementCtx
) => {
  const valid = categoriesFor(data.section);
  const invalid = data.category.filter(category => !valid.includes(category));

  if (invalid.length > 0) {
    ctx.addIssue({
      code: 'custom',
      path: ['category'],
      message: `No pertenecen a la sección ${data.section}: ${invalid.join(', ')}`,
    });
  }
};

export const createProductSchema = z
  .object(productFields)
  .superRefine(checkCategoriesMatchSection);

// An edit may carry only some of the fields, but if category and section do
// arrive they still have to be coherent.
export const updateProductSchema = z
  .object(productFields)
  .partial()
  .superRefine((data, ctx) => {
    if (data.category && data.section) {
      checkCategoriesMatchSection(
        { section: data.section, category: data.category },
        ctx
      );
    }
  });

// --- Sorting ------------------------------------------------------------------
//
// 'default' is the listing's historical order, available first and newest
// first - T-23 made it deterministic, replacing the random shuffle that was
// there before. T-70 adds 'newest' and both price directions on top of the
// same cursor-pagination machinery, without touching the default.
export const SORT_OPTIONS = ['default', 'newest', 'price_asc', 'price_desc'] as const;
export type ProductSort = (typeof SORT_OPTIONS)[number];

// --- Availability filter (T-123) ----------------------------------------------
//
// The buyer's two options, "Disponibles ahora" and "No disponibles", either or
// both selected. 'all' is both, and the default: at night almost no store is
// open, so defaulting to 'available' would show an empty site. "Available" is
// the T-122 badge's rule - see src/server/products/availableSellers.ts.
export const AVAILABILITY_FILTERS = ['all', 'available', 'unavailable'] as const;
export type AvailabilityFilter = (typeof AVAILABILITY_FILTERS)[number];

// The two blocks the 'default' order walks, in order.
export const AVAILABILITY_PHASES = ['available', 'unavailable'] as const;
export type AvailabilityPhase = (typeof AVAILABILITY_PHASES)[number];

// --- Cursor pagination --------------------------------------------------------
//
// The cursor stores the fields of the previous page's last product, in the
// same order the active sort uses, plus the sort itself: that way a cursor
// generated for 'price_asc' cannot be reused by mistake with 'newest' (the
// shape does not match and decodeProductCursor rejects it). Encoded as
// base64url so it travels in the URL without needing escapes.
//
// T-123: every cursor also carries the availability filter it was made under,
// rejected on a mismatch like the sort, and the 'default' one carries which
// block (`phase`) its product came from. It used to carry the product's own
// `availability` boolean instead: a cursor minted before T-123 no longer
// parses, and "load more" on a page loaded before the deploy answers 400 once.
const cursorFields = {
  filter: z.enum(AVAILABILITY_FILTERS),
  id: z.string().regex(objectIdRegex),
};

const cursorPayloadSchema = z.discriminatedUnion('sort', [
  z.object({
    sort: z.literal('default'),
    phase: z.enum(AVAILABILITY_PHASES),
    createdAt: z.string().datetime(),
    ...cursorFields,
  }),
  z.object({
    sort: z.literal('newest'),
    createdAt: z.string().datetime(),
    ...cursorFields,
  }),
  z.object({
    sort: z.literal('price_asc'),
    price: z.number(),
    ...cursorFields,
  }),
  z.object({
    sort: z.literal('price_desc'),
    price: z.number(),
    ...cursorFields,
  }),
]);

export type ProductCursor = z.infer<typeof cursorPayloadSchema>;

export function encodeProductCursor(value: ProductCursor): string {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

// z.NEVER + ctx.addIssue rather than throwing: an invalid cursor is malformed
// input, not an exception - this way safeParse reports it like any other
// invalid field, instead of needing a separate try/catch in the route.
const decodeProductCursor = (
  raw: string,
  ctx: z.RefinementCtx
): ProductCursor | null => {
  if (!raw) return null;
  try {
    return cursorPayloadSchema.parse(
      JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'))
    );
  } catch {
    ctx.addIssue({ code: 'custom', message: 'cursor inválido' });
    return z.NEVER;
  }
};

export const productQuerySchema = z
  .object({
    section: z.enum(SECTIONS).default('antojos'),
    // product and category end up in a $regex, so their length is capped.
    product: z.string().max(100).default(''),
    category: z.string().max(60).default(''),
    university: z.string().max(120).default(''),
    // A malformed sellerId reached Mongo and blew up with a CastError - a
    // 500 caused by a mistyped query parameter.
    sellerId: z
      .union([
        z.string().regex(/^[a-f\d]{24}$/i, 'sellerId debe ser un ObjectId'),
        z.literal(''),
      ])
      .default(''),
    sort: z.enum(SORT_OPTIONS).default('default'),
    availability: z.enum(AVAILABILITY_FILTERS).default('all'),
    limit: z.coerce.number().int().min(1).max(50).default(12),
    cursor: z.string().default('').transform(decodeProductCursor),
  })
  // A cursor encodes its own sort (see above). If it does not match the
  // request's `sort`, "load more" would mix two different orders halfway down
  // the listing - easier to reject it here than to let it produce repeated or
  // skipped results in the client. The same goes for the availability filter.
  .superRefine((data, ctx) => {
    if (!data.cursor) return;

    if (data.cursor.sort !== data.sort) {
      ctx.addIssue({
        code: 'custom',
        path: ['cursor'],
        message: 'el cursor no coincide con el sort pedido',
      });
    }

    if (data.cursor.filter !== data.availability) {
      ctx.addIssue({
        code: 'custom',
        path: ['cursor'],
        message: 'el cursor no coincide con el filtro de disponibilidad pedido',
      });
    }

    // With one option selected there is only that block, so a cursor pointing
    // at the other one was not made by this listing.
    if (
      data.cursor.sort === 'default' &&
      data.availability !== 'all' &&
      data.cursor.phase !== data.availability
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['cursor'],
        message: 'el cursor no coincide con el filtro de disponibilidad pedido',
      });
    }
  });
