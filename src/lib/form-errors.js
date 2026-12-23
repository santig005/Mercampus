import { isNationalPhone, toNationalPhone } from '@/lib/phone';

// T-198: what each form says when something is missing, before any request. The
// browser's own bubbles speak the browser's language, not the page's, and know
// nothing about the photo, the category or the university.

const isBlank = value => !String(value ?? '').trim();

export const missingProductFields = product =>
  [
    isBlank(product.name) && 'name',
    product.category?.length === 0 && 'category',
    // The price field shows zero as empty.
    !(Number(product.price) > 0) && 'price',
    isBlank(product.description) && 'description',
    product.images?.length === 0 && 'images',
  ].filter(Boolean);

export const missingSellerFields = seller =>
  [
    isBlank(seller.businessName) && 'businessName',
    isBlank(seller.description) && 'description',
    isBlank(seller.university) && 'university',
    !isNationalPhone(toNationalPhone(seller.phoneNumber)) && 'phoneNumber',
  ].filter(Boolean);

// The API names fields as the code does (`images.0`, `businessName`). A seller
// knows them by the label on screen. Several errors on one field become one
// line: the first is enough to act on.
export const labelFields = (fields, labels) => {
  if (!Array.isArray(fields)) return [];
  const seen = new Set();
  return fields.flatMap(({ field, message }) => {
    const label = labels[field.split('.')[0]] ?? field;
    if (seen.has(label)) return [];
    seen.add(label);
    return [{ field: label, message }];
  });
};

// What was said about one field, to show it on the field itself.
export const messageFor = (name, fields) =>
  fields?.find?.(({ field }) => field.split('.')[0] === name)?.message ?? null;
