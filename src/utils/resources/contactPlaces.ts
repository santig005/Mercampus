// T-144: the screens with a "contact by WhatsApp" link. A product screen sends
// the product; a store screen has none, so it sends the store.
export const PRODUCT_CONTACT_PLACES = ['product_page', 'product_modal'] as const;
export const SELLER_CONTACT_PLACES = ['seller_page', 'seller_modal'] as const;

export const CONTACT_PLACES = [...PRODUCT_CONTACT_PLACES, ...SELLER_CONTACT_PLACES] as const;
