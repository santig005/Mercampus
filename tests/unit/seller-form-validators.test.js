// T-198 (R3): what the API answers when a seller's form is refused is Spanish
// a seller can act on, not Zod's default English.
import { describe, expect, it } from 'vitest';

import { labelFields } from '@/lib/form-errors';
import { createProductSchema } from '@/lib/validators/product';
import { createSellerSchema } from '@/lib/validators/seller';

const product = {
  name: 'Arepa',
  price: '7000',
  description: 'Rica',
  images: ['https://ik.imagekit.io/test/a.jpg'],
  category: ['Dulces'],
};
const seller = {
  businessName: 'Arepas',
  phoneNumber: '3001234567',
  university: 'Universidad EAFIT',
};
const messages = (schema, body) =>
  schema.safeParse(body).error?.issues.map(issue => issue.message) ?? [];

describe('seller form validators', () => {
  it.each([
    [{ images: [] }, 'Agrega al menos una foto'],
    [{ images: undefined }, 'Agrega al menos una foto'],
    [{ name: 'a'.repeat(121) }, 'El nombre no puede superar 120 caracteres'],
    [{ description: 'a'.repeat(2001) }, 'La descripción no puede superar 2000 caracteres'],
    [{ price: -1 }, 'El precio no puede ser negativo'],
  ])('product %#', (change, message) => {
    expect(messages(createProductSchema, { ...product, ...change })).toEqual([message]);
  });

  it.each([
    [{ university: '' }, 'Elige una universidad de la lista'],
    [{ university: 'Otra' }, 'Elige una universidad de la lista'],
    [{ businessName: 'a'.repeat(121) }, 'El nombre del negocio no puede superar 120 caracteres'],
    [{ slogan: 'a'.repeat(161) }, 'El eslogan no puede superar 160 caracteres'],
    [{ description: 'a'.repeat(2001) }, 'La descripción no puede superar 2000 caracteres'],
    [{ instagramUser: 'a'.repeat(61) }, 'El usuario de Instagram no puede superar 60 caracteres'],
  ])('seller %#', (change, message) => {
    expect(messages(createSellerSchema, { ...seller, ...change })).toEqual([message]);
  });

  it('accepts what it accepted before', () => {
    expect(messages(createProductSchema, { ...product, price: 0 })).toEqual([]);
    expect(messages(createSellerSchema, seller)).toEqual([]);
    expect(messages(createSellerSchema, { ...seller, university: undefined })).toEqual([]);
  });
});

describe('labelFields', () => {
  it('uses the label, once per field, and keeps an unknown name', () => {
    expect(
      labelFields(
        [
          { field: 'images.0', message: 'a' },
          { field: 'images.1', message: 'b' },
          { field: '(raíz)', message: 'c' },
        ],
        { images: 'Fotos' }
      )
    ).toEqual([
      { field: 'Fotos', message: 'a' },
      { field: '(raíz)', message: 'c' },
    ]);
    expect(labelFields(undefined, {})).toEqual([]);
  });
});
