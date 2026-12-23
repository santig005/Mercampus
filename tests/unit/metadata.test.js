import { createTranslator } from 'next-intl';
import { describe, expect, it } from 'vitest';

import en from '../../messages/en.json';
import es from '../../messages/es.json';

import {
  buildProductMetadata,
  buildSellerMetadata,
  SITE_OG_IMAGE,
  titleMetadata,
} from '@/lib/metadata';

describe('titleMetadata (T-76)', () => {
  // The bug this replaced: `template: 'Mercampus'` with no %s. Next.js renders
  // a template without a placeholder literally, so every page that set a plain
  // `title` came out as just 'Mercampus'.
  it('the template interpolates the page title', () => {
    expect(titleMetadata.template).toContain('%s');
  });

  it('the template keeps the site name as a suffix', () => {
    expect(titleMetadata.template).toBe('%s · Mercampus');
  });

  it('a page with no title of its own falls back to the site name', () => {
    expect(titleMetadata.default).toBe('Mercampus');
  });
});

const NBSP = '\u00a0';
const PRODUCT_ID = '64b7f0c2a1b2c3d4e5f60001';
const SELLER_ID = '64b7f0c2a1b2c3d4e5f60718';

const product = {
  id: PRODUCT_ID,
  name: 'Brownie de chocolate',
  description: 'Brownie húmedo con nueces.',
  price: 7000,
  image: 'https://ik.imagekit.io/seed/brownie.jpg',
  section: 'antojos',
  storeName: 'Postres Laura',
};
const seller = {
  id: SELLER_ID,
  businessName: 'Arepas El Parche',
  description: 'Arepas y fritos recién hechos entre clases.',
  slogan: 'De la plancha a tu clase',
  logo: 'https://ik.imagekit.io/seed/logo.png',
};
const language = locale => ({
  locale,
  t: createTranslator({ locale, messages: { es, en }[locale], namespace: 'LinkPreview' }),
});
const forProduct = (changes, locale = 'es') =>
  buildProductMetadata({ ...product, ...changes }, language(locale));
const forSeller = (changes, locale = 'es') =>
  buildSellerMetadata({ ...seller, ...changes }, language(locale));

describe('buildProductMetadata (T-212)', () => {
  it('shows the price in the shared title, written as the page writes it', () => {
    const { openGraph, twitter } = forProduct();
    expect(openGraph.title).toBe(`Brownie de chocolate · $${NBSP}7.000`);
    expect(twitter.title).toBe(openGraph.title);
    expect(openGraph.siteName).toBe('Mercampus');
  });

  it('leaves the tab title to the root layout’s template', () => {
    expect(forProduct().title).toBe('Brownie de chocolate');
  });

  it.each([0, undefined, null, NaN])('shows no price when it is %s', price => {
    expect(forProduct({ price }).openGraph.title).toBe('Brownie de chocolate');
  });

  it('shortens a very long name, never the price', () => {
    const { title } = forProduct({ name: 'Combo gigante de buñuelos '.repeat(5) }).openGraph;
    expect(title.length).toBeLessThanOrEqual(80);
    expect(title).toMatch(/^Combo gigante .*[a-zñ]… · \$\s7\.000$/);
  });

  it('describes it with the store first, the same text everywhere', () => {
    const { description, openGraph, twitter } = forProduct();
    expect(description).toBe('Postres Laura · Brownie húmedo con nueces.');
    expect(openGraph.description).toBe(description);
    expect(twitter.description).toBe(description);
  });

  it('shortens the description at a word, on one line', () => {
    const { description } = forProduct({ description: 'Húmedo,\n\ncon nueces  y arequipe. '.repeat(20) });
    expect(description.length).toBeLessThanOrEqual(160);
    expect(description).toMatch(/^Postres Laura · Húmedo, con nueces y arequipe\. Húmedo.*\p{L}…$/u);
    expect('Húmedo, con nueces y arequipe.').toContain(description.match(/(\p{L}+)…$/u)[1]);
  });

  it('keeps room for the description after a very long store name', () => {
    const { description } = forProduct({ storeName: 'La Repostería Artesanal '.repeat(5) });
    expect(description).toMatch(/^La Repostería Artesanal .*… · Brownie húmedo con nueces\.$/);
  });

  it('never cuts an emoji in half', () => {
    const { description } = forProduct({ description: '👩🏽‍🍳'.repeat(100) });
    expect(description).toMatch(/^Postres Laura · (👩🏽‍🍳)+…$/u);
  });

  it('leaves quotes and emoji as they were typed', () => {
    const { openGraph } = forProduct({ name: '"El Duro" 🍫', description: 'Con "todo" & <más>' });
    expect(openGraph.title).toBe(`"El Duro" 🍫 · $${NBSP}7.000`);
    expect(openGraph.description).toBe('Postres Laura · Con "todo" & <más>');
  });

  it.each([undefined, '', '  \n', JSON.stringify('')])('with no description (%j)', description => {
    expect(forProduct({ description }).description).toBe('Postres Laura · A la venta en Mercampus.');
    expect(forProduct({ description }, 'en').description).toBe(
      'Postres Laura · For sale on Mercampus.'
    );
  });

  it('unwraps a description stored as a JSON string', () => {
    expect(forProduct({ description: JSON.stringify('Real') }).description).toBe(
      'Postres Laura · Real'
    );
  });

  it('a description that parses to an object is used as text', () => {
    expect(forProduct({ description: '{"blocks":[]}' }).description).toBe(
      'Postres Laura · {"blocks":[]}'
    );
  });

  it.each([
    ['antojos', 'es', `/antojos/${PRODUCT_ID}`],
    ['antojos', 'en', `/en/antojos/${PRODUCT_ID}`],
    ['marketplace', 'es', `/marketplace/${PRODUCT_ID}`],
    ['marketplace', 'en', `/en/marketplace/${PRODUCT_ID}`],
  ])('is canonical at its own page (%s, %s)', (section, locale, path) => {
    const metadata = forProduct({ section }, locale);
    expect(metadata.alternates.canonical).toBe(path);
    expect(metadata.openGraph.url).toBe(path);
  });

  it('uses the photo as it is, in the large card', () => {
    const { openGraph, twitter } = forProduct();
    // No width or height: the photo's shape is not known, and a wrong one is
    // worse than none.
    expect(openGraph.images).toEqual([{ url: product.image }]);
    expect(twitter.images).toEqual([{ url: product.image }]);
    expect(twitter.card).toBe('summary_large_image');
  });

  it.each([undefined, ''])('without photos (%j) shows the site’s image, small', image => {
    const { openGraph, twitter } = forProduct({ image });
    expect(openGraph.images).toEqual([SITE_OG_IMAGE]);
    expect(twitter.images).toEqual([SITE_OG_IMAGE]);
    expect(twitter.card).toBe('summary');
  });
});

describe('buildSellerMetadata', () => {
  it('names the business; the template adds the site to the tab only', () => {
    const metadata = forSeller();
    expect(metadata.title).toBe('Arepas El Parche');
    expect(metadata.openGraph.title).toBe('Arepas El Parche · Mercampus');
    expect(metadata.twitter.title).toBe('Arepas El Parche · Mercampus');
    expect(metadata.openGraph.siteName).toBe('Mercampus');
  });

  it('describes it with the description, then the slogan, then a general text', () => {
    expect(forSeller().description).toBe(seller.description);
    expect(forSeller({ description: '' }).description).toBe(seller.slogan);
    const none = { description: undefined, slogan: '' };
    expect(forSeller(none).description).toBe('Conócelo en Mercampus.');
    expect(forSeller(none, 'en').description).toBe('Find it on Mercampus.');
  });

  it('shortens a long description at a word', () => {
    const { description } = forSeller({ description: 'arepas y fritos '.repeat(30) });
    expect(description.length).toBeLessThanOrEqual(160);
    expect(description).toMatch(/(arepas|y|fritos)…$/);
  });

  it('is canonical at its own page', () => {
    expect(forSeller().alternates.canonical).toBe(`/antojos/sellers/${SELLER_ID}`);
    expect(forSeller({}, 'en').openGraph.url).toBe(`/en/antojos/sellers/${SELLER_ID}`);
  });

  it("puts the seller's logo in openGraph and twitter", () => {
    expect(forSeller().openGraph.images).toEqual([{ url: seller.logo }]);
    expect(forSeller().twitter.images).toEqual([{ url: seller.logo }]);
  });
});
