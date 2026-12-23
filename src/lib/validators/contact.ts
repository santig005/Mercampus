import { z } from 'zod';

import { productIdSchema } from '@/lib/validators/product';
import { sellerIdSchema } from '@/lib/validators/seller';
import { PRODUCT_CONTACT_PLACES, SELLER_CONTACT_PLACES } from '@/utils/resources/contactPlaces';

// Zod drops the keys that are not declared: a `sellerId` sent with a product
// never gets past here, because the store comes from the product itself.
export const contactSchema = z.discriminatedUnion('place', [
  z.object({ place: z.enum(PRODUCT_CONTACT_PLACES), productId: productIdSchema }),
  z.object({ place: z.enum(SELLER_CONTACT_PLACES), sellerId: sellerIdSchema }),
]);

export type Contact = z.infer<typeof contactSchema>;
