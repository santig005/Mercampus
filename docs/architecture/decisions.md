# Decision records

Five decisions that explain why the [architecture](README.md) looks the way it
does. Each one is summarised from its source, which has the measurements and
the alternatives. `T-xx` ids are entries in [`ROADMAP.md`](../../ROADMAP.md).

## 1. Two database projects, not two databases

- **Context:** production, previews and laptops shared one MongoDB connection
  string, so any local script could change real data.
- **Decision:** a second Atlas *project* for everything that is not production,
  instead of a second database in the same cluster.
- **Consequence:** the development credential cannot open production at all, and
  both stay on the free tier, which is granted per project. The development
  database starts empty and has to be seeded.
- **Source:** T-63, 2026-09-14.

## 2. Stay on Clerk's development instance

- **Context:** moving production to a Clerk production instance was tried and
  took the site down. That kind of instance needs a domain you own, and the
  project's domain had expired.
- **Decision:** revert the same day and stay on the development instance until
  there is a domain.
- **Consequence:** the site works, but every environment shares one user pool,
  and accounts from the old instance have to be re-linked by hand with
  `scripts/reclaim-account.mjs`.
- **Source:** T-64, T-64b.

## 3. Rate limits counted in MongoDB

- **Context:** the write routes had no limits. A counter in memory does not work
  on serverless functions, because each instance has its own.
- **Decision:** count in the MongoDB the app already depends on, instead of
  adding Redis and another account.
- **Consequence:** no new dependency, and old counters expire through a TTL
  index. Each limited request costs one more write, and if the counter itself
  fails the request is let through.
- **Source:** T-154, 2026-11-04; `src/server/rate-limit/rateLimit.ts`.

## 4. Availability is computed when read

- **Context:** most products said "available" while their store was closed,
  because the badge only looked at the product's own switch.
- **Decision:** compute the state from the schedule on every read, with one
  shared rule, instead of trusting the flag the cron stores. A seller with no
  schedule gets a neutral label, not "closed".
- **Consequence:** badges are exact and can say when a store opens next. The rule
  exists twice, as a function and as a query, and a test has to keep them equal.
- **Source:** T-122 and T-123, 2026-09-14; `src/lib/store-availability.ts`.

## 5. The browser calls the API with a relative URL

- **Context:** client components called Server Actions that fetched the app's
  own API through an absolute URL. That URL was the same in every environment,
  so a preview read and wrote production's data.
- **Decision:** fetch `/api/...` straight from the browser, instead of making the
  absolute URL depend on the environment.
- **Consequence:** a deployment can only talk to itself, there is one network hop
  less, and Clerk's cookie identifies the user without passing tokens around.
  Moving the reads to server components is still pending (T-31).
- **Source:** T-112 and T-112b, 2026-09-14; `src/services/browserApi.js`.
