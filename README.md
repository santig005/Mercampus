# Mercampus

A marketplace where university students in Colombia buy and sell food from
each other — and, in a second, smaller section, non-food items (accessories,
makeup, clothes). Browsing is scoped to a university (a selector at the top
of the page, e.g. "Universidad EAFIT"): sign up, list what you're selling,
and buyers reach you over WhatsApp to close the deal.

Live at [mercampus.vercel.app](https://mercampus.vercel.app).

**How it is built:** [docs/architecture](docs/architecture/README.md) has the
diagrams (containers, code layers, data model, key flows, delivery pipeline)
and the reasons behind them. The short version:

```mermaid
flowchart LR
  buyer(["Buyer<br/>no account needed"])
  seller(["Seller"])
  admin(["Admin"])

  app["<b>Mercampus</b><br/>Next.js web app"]

  whatsapp["WhatsApp<br/>chat and payment agreement"]
  ga["Google Analytics<br/>and Tag Manager"]
  clerk["Clerk<br/>accounts, sessions, admin role"]
  imagekit["ImageKit<br/>product photos, logos"]

  buyer -->|"browses, reports"| app
  seller -->|"publishes products, sets hours"| app
  admin -->|"approves sellers, reads reports"| app

  app -->|"deep link"| whatsapp
  app -->|"events"| ga
  app --> clerk
  app --> imagekit
```

## Screenshots

The product listing (`/antojos`), light and dark:

<p>
  <img src="docs/audits/t-67/listing__desktop__light.png" width="49%" alt="Product listing, light theme" />
  <img src="docs/audits/t-67/listing__desktop__dark.png" width="49%" alt="Product listing, dark theme" />
</p>

Product detail and seller profile:

<p>
  <img src="docs/audits/t-67/product-detail__desktop__light.png" width="49%" alt="Product detail page" />
  <img src="docs/audits/t-67/seller-profile__desktop__light.png" width="49%" alt="Seller profile page" />
</p>

These are real renders taken for [T-67](docs/audits/t-67/README.md), not
mockups — see that folder for the full audit and more screens (seller
onboarding, product management, the availability badges from
[T-122](docs/audits/t-122/)/[T-123](docs/audits/t-123/)). One thing to know
looking at them: the seed data used to take them points at placeholder image
URLs, so product photos render as the Mercampus logo instead of real food —
that's a fixture limitation, not a bug in the app.

## What's implemented

- A product catalog split into two sections — `antojos` (food) and
  `marketplace` (everything else) — with categories, search, and an
  availability badge computed from each seller's weekly schedule, plus a
  time-limited override for opening outside it.
- Seller accounts: registration, an admin approval step before a seller's
  products are listed, product management (add/edit), weekly opening-hours
  schedules, and a switch to pause the store.
- Buyer contact is a WhatsApp deep link per product — there's no in-app cart
  or checkout yet. An `Order` model with its state machine exists
  (`src/utils/models/orderSchema.ts`), and so does a seller panel that reads
  it (`/antojos/sellers/panel`), but nothing creates orders, so the panel is
  empty.
- An admin section to approve or reject sellers (`/admin/sellers`), with an
  append-only history of each decision, and to read what buyers have reported
  (`/admin/reports`). A PQRS form (`/antojos/pqrs`) takes general
  complaints and suggestions.
- Spanish is the default UI language. The landing page, catalog, product and
  seller pages, sign-in and seller forms are also in English under `/en`, via
  `next-intl`. Still Spanish only: the admin section, the seller panel, the
  PQRS form and the mini-game. What sellers write is never translated.

## Stack

- **[Next.js 14](https://nextjs.org)**, App Router — `src/app/`.
- **MongoDB** via **Mongoose** — schemas in `src/utils/models/`.
- **[Clerk](https://clerk.com)** for authentication, including its Next.js
  middleware (`src/middleware.js`) gating signed-in routes.
- **[ImageKit](https://imagekit.io)** for product image storage and
  delivery (`src/utils/imagekit.js`, `src/app/api/images/`).
- **Tailwind CSS + daisyUI** for styling and theming (light/dark).
- **Zod** for request validation at API boundaries.
- **[Vercel](https://vercel.com)** for hosting (`vercel.json`). Each
  seller's stored "open now" flag is refreshed by hitting a deployed API
  route every 10 minutes from a GitHub Actions workflow
  (`.github/workflows/availability-cron.yml`) — `vercel.json`'s own cron
  entry calls the same route too, but only once a day, since Vercel's free
  tier caps native crons at that frequency.
- **[Sentry](https://sentry.io)** for error reporting: wired in the code, off
  until a DSN is set (`docs/observability.md`).
- **Vitest** for unit/integration tests, **Playwright** for e2e.

## Environment variables

Copy `.env.example` to `.env` and fill in the values — it's the source of
truth for every variable this app reads, with comments on where each one
comes from and any gotcha attached to it (e.g. ImageKit's private key must
never carry the `NEXT_PUBLIC_` prefix). This README won't repeat actual
values; none of them belong in a public document, and `.env` is gitignored.

At minimum, local development needs a MongoDB connection string and a Clerk
key pair; uploading images needs ImageKit's keys too.

## Running it locally

```bash
npm ci
cp .env.example .env   # then fill in the values
npm run dev
```

Seed some test data (idempotent — safe to run more than once):

```bash
npm run seed
```

`npm run seed` refuses to run against anything that isn't `localhost` unless
you pass `--yes` — that guard exists on purpose, to keep a misconfigured
`MONGO_URI` from wiping a shared database. Don't remove it.

## Running the tests

```bash
npm run verify    # lint + dead code + typecheck + test + build — the CI gate (`quality`)
npm run test      # Vitest unit/integration tests only
npm run test:e2e  # Playwright, orchestrated by scripts/e2e.mjs
npm run test:visual  # screenshots vs. committed baselines (tests/visual/README.md)
```

`npm run test:e2e` needs more than `.env`: Clerk's middleware performs a
handshake against Clerk's own servers on every request, so a fake or missing
publishable key makes it answer 400 on every route, including public ones.
You need a real Clerk **development**-instance key pair —
`NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY` — the latter used
to create and delete a throwaway account for the signed-in specs. `.env` in
local dev already carries both; CI only runs the e2e/lighthouse jobs when a
repo variable (`E2E_ENABLED`) and the corresponding secrets are set (see
`.github/workflows/ci.yml`), since a fork's PR never receives repo secrets.

## The agentic pipeline

Most of the day-to-day work on this repo — bug fixes, small features, audits,
this README — is written by an AI agent working from `ROADMAP.md`, which is
the actual task backlog and contract (each entry states what "done" means).
A short version of how a change gets to production:

1. An agent takes one unchecked `ROADMAP.md` task, branches
   `agent/<task-id>` off `agent/develop`, and opens a PR back into
   `agent/develop`.
2. GitHub Actions runs the `quality` check (`npm run verify`) on that PR.
   The agent merges its own PR, but only once `quality` is green — never on
   red or pending.
3. Tasks marked `Nightly: yes` in `ROADMAP.md` are the ones an unattended
   run may take — one task per run, and it never merges into `develop` or
   `main` itself. No workflow in this repository starts those runs.
4. Promoting `agent/develop → develop → main` (production) is a manual step
   a human reviews and merges.

The rules an agent works under live in `CLAUDE.md` — things like "one
ROADMAP task per PR," "no change without a way to verify it," and "never
push to `main` or `develop` directly."

## Project structure

```
src/
  app/            routes (pages + surviving API routes)
  components/     UI, no data access
  server/         data access and business logic (server-only) — target
  lib/            pure utilities, Zod validators, logger — target
  services/       client → own API over a relative URL (browserApi.js +
                  domain wrappers) — a different problem than server/, not
                  its pre-refactor stand-in
  utils/          utils/lib/auth.ts (identity/ownership) is core, just parked
                  here; the rest of utils/ is the pre-refactor equivalent of lib/
  models/         Mongoose schemas — target (currently src/utils/models/,
                  no open task is assigned to move it; see CLAUDE.md, T-140)
scripts/          one-off scripts and migrations
tests/            unit/integration (Vitest) and e2e (Playwright)
```

`server/` and `lib/` are where most new code goes, but `services/` is not
being phased out — it solves a problem `server/` doesn't. `utils/` is mixed:
`utils/lib/auth.ts` is core, the rest is pre-refactor code still in real use.
See `CLAUDE.md`'s "Estructura objetivo" before assuming anything under
`utils/`, `services/`, or `context/` is dead.

## License

MIT — see [LICENSE](LICENSE).
