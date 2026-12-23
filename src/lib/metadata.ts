import { localizedHref } from '@/i18n/routing';
import { productPath } from '@/lib/sitemap';
import { formatValue } from '@/utils/utilFn';
import type { ProductPreview } from '@/server/products/getProductForMetadata';
import type { SellerPreview } from '@/server/sellers/getSellerForMetadata';

export const SITE_NAME = 'Mercampus';

// T-74: the canonical public origin, shared by the root layout's
// `metadataBase` and by the sitemap, so the two can't drift apart.
//
// Deliberately a constant and not `NEXT_PUBLIC_URL`: that variable is the
// client's API base and the test harnesses set it to http://localhost:<port>
// (scripts/e2e.mjs, scripts/lighthouse.mjs). A sitemap is required to list
// URLs on its own host, so picking it up from there risks publishing a
// sitemap full of localhost links the day it is set wrong - worse than
// having no sitemap at all. If the domain changes, it changes here.
export const SITE_URL = 'https://mercampus.vercel.app';

// T-162: the root layout's icons and share image, kept here so a test can
// check each file actually exists (importing layout.jsx pulls in Clerk,
// next/font and the global CSS).
//
// These used to point at /favicon-16x16.png, /favicon-32x32.png,
// /android-chrome-192x192.png, /android-chrome-512x512.png and
// /apple-touch-icon.png. None of them was ever added to public/ - all 404 in
// production (measured 2026-09-26) - and the 512 one was also the Open Graph
// image, so every shared link that was not a product or a seller previewed
// with a broken image. Only files that exist are declared now: the two
// 512x512 icons public/manifest.json already uses, and favicon.ico (which is
// a PNG despite the extension; declared as what it is). T-208: 96x96, because
// every first visit downloads it and at 512x512 it was 100 KB.
//
// icon512_rounded.png has transparent rounded corners - right for a browser
// tab. icon512_maskable.png is the full-bleed orange square - right where the
// platform applies its own mask (iOS home screen) and for a share preview,
// where transparent corners render as black or white.
export const SITE_ICONS = {
  icon: [
    { url: '/favicon.ico', sizes: '96x96', type: 'image/png' },
    { url: '/icon512_rounded.png', sizes: '512x512', type: 'image/png' },
  ],
  shortcut: '/favicon.ico',
  apple: '/icon512_maskable.png',
};

export const SITE_OG_IMAGE = {
  url: '/icon512_maskable.png',
  width: 512,
  height: 512,
  alt: 'Mercampus',
};

// T-76: the root layout's title config, kept here next to the builders that
// depend on it rather than inline in layout.jsx, so the `%s` can be asserted
// in a unit test (importing layout.jsx pulls in Clerk, next/font and the
// global CSS).
//
// It used to read `template: 'Mercampus'`. A template needs a `%s` to
// interpolate the child page's title into it; without one Next.js renders the
// literal string, so any page setting a plain `title: '...'` silently came
// out as just 'Mercampus'. Every page and layout under src/app was audited
// before changing this: nothing was relying on the old behaviour, because
// nothing sets a plain title - the only three pages with metadata (product
// and seller detail) go through the builders below, which used
// `title.absolute` to step around this exact bug. Now they don't have to.
export const titleMetadata = {
  template: `%s · ${SITE_NAME}`,
  default: SITE_NAME,
};

// Descriptions are sometimes stored as a JSON string (see parseIfJSON in
// utilFn.js, which those same screens already use to display them). There it
// can return an object when JSON.parse succeeds - a meta description has to
// be plain text, so a non-string result is discarded rather than rendered
// broken.
// Exported for src/lib/structured-data.ts: the Product markup's description
// needs the same JSON-string unwrapping these Open Graph builders already do,
// not a second copy of the rule.
export function plainTextDescription(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  try {
    const parsed = JSON.parse(raw);
    return typeof parsed === 'string' ? parsed : raw;
  } catch {
    return raw;
  }
}

const NAME_LENGTH = 60;
const DESCRIPTION_LENGTH = 160;

const graphemes = new Intl.Segmenter('es', { granularity: 'grapheme' });

// On one line, cut after a whole word and never inside an emoji.
function shorten(text: string, max: number): string {
  const line = text.replace(/\s+/g, ' ').trim();
  if (line.length <= max) return line;

  let cut = '';
  for (const { segment } of graphemes.segment(line)) {
    if (cut.length + segment.length > max - 1) break;
    cut += segment;
  }
  const lastSpace = cut.lastIndexOf(' ');
  // A single endless word has to be cut somewhere.
  if (line[cut.length] !== ' ' && lastSpace > max / 2) cut = cut.slice(0, lastSpace);
  return `${cut.replace(/[\s,;:·-]+$/, '')}…`;
}

type PreviewLanguage = {
  locale: string;
  /** The `LinkPreview` messages in that locale. */
  t: (key: 'productNoDescription' | 'sellerNoDescription') => string;
};

type Preview = {
  tabTitle: string;
  title: string;
  description: string;
  image: string | undefined;
  path: string;
};

// The canonical is the item's own page in the visitor's language, because the
// same preview is served at the list with ?producto= or ?vendedor= (T-212).
// og:site_name is repeated here: a page's openGraph replaces the layout's whole.
// Without a photo, the site's own image, in the small card its square shape fits.
function linkPreview({ tabTitle, title, description, image, path }: Preview) {
  const images = [image ? { url: image } : SITE_OG_IMAGE];

  return {
    title: tabTitle,
    description,
    alternates: { canonical: path },
    openGraph: {
      title,
      description,
      images,
      url: path,
      siteName: SITE_NAME,
      type: 'website' as const,
    },
    twitter: {
      card: image ? ('summary_large_image' as const) : ('summary' as const),
      title,
      description,
      images,
    },
  };
}

// T-69: a shared link (WhatsApp, Instagram) used to fall back to layout.jsx's
// generic metadata - the same title and image for every product and seller.
//
// T-212: the shared title ends in the price, the first question of whoever gets
// the link, so a long name is shortened to keep it in sight. The tab and the
// search result keep `<name> · Mercampus`, from the root layout's template:
// there the site is what tells one tab from another, and a price in a search
// result would go stale.
export function buildProductMetadata(product: ProductPreview, { locale, t }: PreviewLanguage) {
  const price = formatValue(product.price);
  const name = shorten(product.name, NAME_LENGTH);
  const store = shorten(product.storeName, NAME_LENGTH);
  const description =
    plainTextDescription(product.description)?.trim() || t('productNoDescription');

  return linkPreview({
    tabTitle: product.name,
    title: price ? `${name} · ${price}` : name,
    description: `${store} · ${shorten(description, DESCRIPTION_LENGTH - store.length - 3)}`,
    image: product.image,
    path: localizedHref(productPath(product), locale),
  });
}

export function buildSellerMetadata(seller: SellerPreview, { locale, t }: PreviewLanguage) {
  const description =
    plainTextDescription(seller.description)?.trim() ||
    seller.slogan?.trim() ||
    t('sellerNoDescription');

  return linkPreview({
    tabTitle: seller.businessName,
    title: `${shorten(seller.businessName, NAME_LENGTH)} · ${SITE_NAME}`,
    description: shorten(description, DESCRIPTION_LENGTH),
    image: seller.logo,
    path: localizedHref(`/antojos/sellers/${seller.id}`, locale),
  });
}
