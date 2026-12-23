#!/usr/bin/env node
// T-158: orchestrates the visual suite - in-memory Mongo + deterministic seed,
// a build, and Playwright comparing each screen with its committed baseline.
//
//   npm run test:visual
//
// See tests/visual/README.md for how a baseline is updated. It needs the same
// real Clerk development keys as scripts/e2e.mjs, for the same reason.
//
// It is not a flag of e2e.mjs because it needs different data: that suite's
// availability specs rely on a store that opens and closes with the clock, and
// its signed-in specs write to the database.

import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, globSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';

import { seedDatabase } from './seed.mjs';
import { Product } from '@/utils/models/productSchema';
import { Seller } from '@/utils/models/sellerSchema';

const PORT = Number(process.env.E2E_PORT || 3100);
const RESULTS_DIR = 'test-results/visual';
const NEW_BASELINES_DIR = 'test-results/visual-new-baselines';

if (!process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY || !process.env.CLERK_SECRET_KEY) {
  console.error(
    'visual: missing NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY or CLERK_SECRET_KEY.\n' +
      "        Clerk's middleware answers 400 on every route without real keys.\n" +
      '        Locally they come from .env; in CI, from the workflow.'
  );
  process.exit(1);
}

const run = (command, env) =>
  new Promise(resolve => {
    const child = spawn(command, { shell: true, stdio: 'inherit', env });
    child.on('close', code => resolve(code ?? 1));
  });

// The seed is shared with other suites, so what a photograph needs on top of it
// is applied here.
async function makeSeedDeterministic({ ids }) {
  // The badge follows the schedule and the server's clock. An override that
  // never expires keeps the store open, so nothing has to be masked.
  await Seller.updateOne(
    { _id: ids.approvedSeller },
    { $set: { availabilityOverrideUntil: new Date('2999-01-01') } }
  );

  // Product.create() saves in parallel, so both createdAt (the listing's order)
  // and the insertion order (the seller page's) can change between runs.
  // ObjectIds are generated in the seed's own order. Native driver: Mongoose's
  // timestamps would overwrite createdAt.
  const products = await Product.collection.find().sort({ _id: 1 }).toArray();
  await Product.collection.deleteMany({});
  await Product.collection.insertMany(
    products.map((product, index) => ({
      ...product,
      createdAt: new Date(Date.UTC(2026, 0, 31 - index)),
      // Two photos make the carousel draw its dots. The active one is the only
      // `bg-primary-orange` surface these screens show at rest, which is the
      // class T-100 got wrong.
      images: product._id.equals(ids.approvedProduct)
        ? [...product.images, ...product.images]
        : product.images,
    }))
  );
}

// Playwright leaves `<name>-actual.png` beside each failure. Copied under the
// baseline's own name, so accepting them is one download into one folder. The
// hash lets a reviewer check that the committed file is the one CI produced.
function collectNewBaselines() {
  const actuals = globSync(`${RESULTS_DIR}/**/*-actual.png`).sort();
  if (actuals.length === 0) return;

  mkdirSync(NEW_BASELINES_DIR, { recursive: true });
  console.log(`\n──── proposed baselines (${NEW_BASELINES_DIR}) ────`);
  let bytes = 0;
  for (const actual of actuals) {
    const name = basename(actual).replace(/-actual\.png$/, '.png');
    const image = readFileSync(actual);
    bytes += image.length;
    cpSync(actual, join(NEW_BASELINES_DIR, name));
    console.log(`${createHash('sha256').update(image).digest('hex')}  ${name}  ${image.length}`);
  }
  console.log(`${actuals.length} images, ${bytes} bytes`);
}

let server;
try {
  rmSync(NEW_BASELINES_DIR, { recursive: true, force: true });

  console.log('\n──── in-memory database ────');
  server = await MongoMemoryServer.create();
  const uri = `${server.getUri()}mercampus_visual`;
  await mongoose.connect(uri);
  const summary = await seedDatabase();
  await makeSeedDeterministic(summary);
  await mongoose.disconnect();

  const env = {
    ...process.env,
    // Always the in-memory database, never the one in .env.
    MONGO_URI: uri,
    NEXT_PUBLIC_URL: `http://localhost:${PORT}`,
    E2E_PORT: String(PORT),
    E2E_PRODUCT_ID: summary.ids.approvedProduct,
    E2E_SELLER_ID: summary.ids.approvedSeller,
    // Pinned for the same reason as in e2e.mjs.
    NEXT_PUBLIC_CLERK_SIGN_IN_URL: '/auth/login',
    NEXT_PUBLIC_CLERK_SIGN_UP_URL: '/auth/register',
  };

  console.log('\n──── build ────');
  process.exitCode = await run('npx next build', env);

  if (process.exitCode === 0) {
    console.log('\n──── playwright ────');
    const args = ['--config=tests/visual/playwright.config.js', ...process.argv.slice(2)];
    process.exitCode = await run(`npx playwright test ${args.join(' ')}`, env);
    collectNewBaselines();

    // TEMPORARY PROOF - reverted in the next commit.
    const compare = extra => run(`npx playwright test ${args.join(' ')} ${extra}`, env);
    console.log('\n──── PROOF A: same build, three times, against the images above ────');
    console.log(`PROOF A exit code: ${await compare('--repeat-each=3')}`);
    const file = 'src/components/Carousel.jsx';
    const source = readFileSync(file, 'utf8');
    writeFileSync(file, source.replace("'bg-primary-orange'", "'bg-primary'"));
    console.log('\n──── PROOF B: bg-primary where bg-primary-orange belongs ────');
    if ((await run('npx next build', env)) !== 0) throw new Error('proof build failed');
    console.log(`PROOF B exit code: ${await compare('')}`);
  }
} finally {
  await server?.stop();
}
