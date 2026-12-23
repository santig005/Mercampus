import { expect, test } from '@playwright/test';

// T-212: what WhatsApp shows of a pasted link, read as it reads it: the raw
// HTML, no browser. Next puts the tags in <head> for the agents it knows as
// previewers, and streams them later for everybody else.
const PRODUCT_ID = process.env.E2E_PRODUCT_ID; // 'Arepa de queso'
const MARKETPLACE_PRODUCT_ID = process.env.E2E_MARKETPLACE_PRODUCT_ID; // 'Termo Mercampus'
const PENDING_PRODUCT_ID = process.env.E2E_PENDING_PRODUCT_ID; // 'Brownie de chocolate'
const SELLER_ID = process.env.E2E_SELLER_ID; // 'Arepas El Parche'
const SITE = 'https://mercampus.vercel.app';

const attribute = (tag, name) => tag.match(new RegExp(`${name}="([^"]*)"`))?.[1];

const previewOf = async (request, path) => {
  const response = await request.get(path, { headers: { 'user-agent': 'WhatsApp/2.23.20.0' } });
  expect(response.status()).toBe(200);
  const html = await response.text();
  const head = html.slice(0, html.indexOf('</head>'));
  const tags = head.match(/<(meta|link)\b[^>]*>/g);
  const meta = name => {
    const found = tags.filter(tag => [attribute(tag, 'property'), attribute(tag, 'name')].includes(name));
    expect(found.length, `${name} at most once`).toBeLessThan(2);
    return found[0] && attribute(found[0], 'content');
  };
  const canonical = tags.find(tag => attribute(tag, 'rel') === 'canonical');

  return {
    html,
    tab: head.match(/<title>([^<]*)<\/title>/)?.[1],
    title: meta('og:title'),
    description: meta('og:description'),
    pageDescription: meta('description'),
    image: meta('og:image'),
    site: meta('og:site_name'),
    url: meta('og:url'),
    card: meta('twitter:card'),
    canonical: canonical && attribute(canonical, 'href'),
  };
};
const tagsOf = async (request, path) => {
  const { html, ...tags } = await previewOf(request, path);
  return tags;
};

test('a shared product shows its price, store and photo', async ({ request }) => {
  const description = 'Arepas El Parche · Arepa de maíz con queso costeño derretido.';
  expect(await tagsOf(request, `/antojos/${PRODUCT_ID}?source=share`)).toEqual({
    tab: 'Arepa de queso · Mercampus',
    title: expect.stringMatching(/^Arepa de queso · \$\s6\.000$/),
    description,
    pageDescription: description,
    image: 'https://ik.imagekit.io/seed/arepa.jpg',
    site: 'Mercampus',
    url: `${SITE}/antojos/${PRODUCT_ID}`,
    card: 'summary_large_image',
    canonical: `${SITE}/antojos/${PRODUCT_ID}`,
  });
});

for (const [list, own, name] of [
  [`/antojos?producto=${PRODUCT_ID}`, `/antojos/${PRODUCT_ID}`, 'Arepa de queso'],
  [`/en/antojos?producto=${PRODUCT_ID}`, `/en/antojos/${PRODUCT_ID}`, 'Arepa de queso'],
  [`/marketplace?producto=${MARKETPLACE_PRODUCT_ID}`, `/marketplace/${MARKETPLACE_PRODUCT_ID}`, 'Termo Mercampus'],
  [`/antojos?vendedor=${SELLER_ID}`, `/antojos/sellers/${SELLER_ID}`, 'Arepas El Parche'],
  [`/en/antojos/sellers/list?vendedor=${SELLER_ID}`, `/en/antojos/sellers/${SELLER_ID}`, 'Arepas El Parche'],
]) {
  test(`${list} is previewed as ${own}`, async ({ request }) => {
    const tags = await tagsOf(request, list);
    expect(tags.title).toContain(name);
    expect(tags.canonical).toBe(`${SITE}${own}`);
    expect(tags).toEqual(await tagsOf(request, own));
  });
}

for (const [what, query] of [
  ['unknown', 'producto=64b7f1c2a1b2c3d4e5f60718'],
  ['malformed', 'producto=not-an-id'],
  ['hidden', `producto=${PENDING_PRODUCT_ID}`],
]) {
  test(`an ${what} id keeps the list's preview`, async ({ request }) => {
    const { html, ...tags } = await previewOf(request, `/antojos?${query}`);
    expect(tags).toEqual(await tagsOf(request, '/antojos'));
    expect(tags.tab).toBe('Antojos · Mercampus');
    expect(html).not.toContain('Brownie de chocolate');
  });
}
