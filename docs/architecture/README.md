# Architecture

Mercampus is one Next.js 14 application on Vercel, one MongoDB database per
environment, and three hosted services it does not own: Clerk (identity),
ImageKit (photos) and WhatsApp (where a sale is actually closed). There is no
separate backend, queue or cache.

This page goes from the outside in, following the levels of the
[C4 model](https://c4model.com): context, containers, code layers, then data
and a few flows. Every box and arrow was read from the code. It describes the
branch you are reading; production is whatever `main` holds.

Ids such as `T-63` are entries in [`ROADMAP.md`](../../ROADMAP.md), the
project's backlog and decision log. Search that file for the id. The decisions
that shaped the system are summarised in [`decisions.md`](decisions.md).

1. [Context](#1-context)
2. [Containers and environments](#2-containers-and-environments)
3. [Code layers](#3-code-layers)
4. [Data model](#4-data-model)
5. [Flows](#5-flows)
6. [Delivery pipeline](#6-delivery-pipeline)
7. [Known gaps](#7-known-gaps)

## 1. Context

```mermaid
flowchart LR
  buyer(["Buyer<br/>no account needed"])
  seller(["Seller"])
  admin(["Admin"])

  app["<b>Mercampus</b><br/>Next.js web app"]

  clerk["Clerk<br/>accounts, sessions, admin role"]
  imagekit["ImageKit<br/>product photos, logos"]
  whatsapp["WhatsApp<br/>chat and payment agreement"]
  ga["Google Analytics<br/>and Tag Manager"]

  buyer -->|"browses, reports"| app
  seller -->|"publishes products, sets hours"| app
  admin -->|"approves sellers, reads reports"| app

  app --> clerk
  app --> imagekit
  app -->|"deep link"| whatsapp
  app -->|"events"| ga
```

**What to notice:** the product ends at a WhatsApp link. There is no cart, no
checkout and no payment, so Mercampus knows who sells what and when they are
open, but not what was sold. Buyers can do everything without signing in; an
account only matters once you want to sell or administer.

## 2. Containers and environments

```mermaid
flowchart TB
  browser["<b>Browser</b><br/>React client components"]
  cron["GitHub Actions<br/>cron, every 10 min"]

  subgraph vercel["Vercel: one Next.js deployment"]
    mw["<b>Middleware</b> (edge)<br/>session gate, admin gate, locale"]
    pages["<b>Pages and layouts</b><br/>server components"]
    api["<b>API routes</b><br/>/api/*"]
  end

  mongo[("MongoDB Atlas")]
  clerk["Clerk"]
  imagekit["ImageKit"]
  sentry["Sentry"]

  browser -->|"pages, and fetch /api with the session cookie"| mw
  mw --> pages
  mw --> api
  cron -->|"shared secret"| api
  pages -->|"Mongoose"| mongo
  api -->|"Mongoose"| mongo
  mw -->|"is this user an admin?"| clerk
  clerk -->|"signed webhook: user events"| api
  api -->|"upload, delete"| imagekit
  vercel -.->|"wired, not switched on"| sentry
```

**What to notice:**

- **The browser is the API's main client.** Server components read MongoDB
  directly, but mostly for metadata, guards and a few seller screens. The
  listings and the detail views load in the browser through `/api`, with a
  relative URL and Clerk's cookie
  ([decision 5](decisions.md#5-the-browser-calls-the-api-with-a-relative-url)).
- **The middleware checks identity before language.** It runs the session gate,
  then the admin gate, and locale routing last, so translating a page can never
  un-gate it (`src/middleware.js`, T-81). It runs on every request, including
  the two arrows drawn straight to the API for legibility.
- **Middleware is not the only lock.** Handlers that change a seller's data check
  identity and ownership again themselves (`src/utils/lib/auth.ts`).
- **The frequent cron lives in GitHub Actions** because Vercel's free plan
  allows one cron run a day. `vercel.json` keeps that daily run as a fallback
  (T-14).
- **Sentry is scaffolding for now.** The code never starts it without a DSN,
  and creating the account is still open (T-60b).

Not drawn: the browser also talks to Clerk (sign-in), ImageKit (photos are
plain `<img>` URLs) and Google directly.

### Which environment uses what

| | Production | Preview and local development | CI |
|---|---|---|---|
| **MongoDB** | its own Atlas project | a second Atlas project, with a user that cannot open production | in-memory server, created per run |
| **Clerk** | shared instance | same instance | same instance, with a throwaway account per e2e run |
| **Clerk webhook** | yes | no: `npm run seed:team` creates the `User` instead | no |
| **ImageKit** | shared account | same account, same folders | not used |
| **Availability cron** | yes | no | no |

The database is properly separated (T-63); the two hosted services are not
(T-64, T-118). A preview cannot reach production's data, but a photo uploaded from
one lands next to the real ones.

## 3. Code layers

```mermaid
flowchart TB
  subgraph client["Runs in the browser"]
    components["<b>components/, context/</b><br/>UI and client state"]
    services["<b>services/</b><br/>fetch wrappers for our API"]
  end

  subgraph srv["Runs on the server"]
    pages["<b>app/</b><br/>pages, layouts"]
    routes["<b>app/api/</b><br/>route handlers"]
    server["<b>server/</b><br/>queries, server-only logic"]
    core["<b>utils/</b> core<br/>models, connectDB, auth"]
  end

  shared["<b>lib/, utils/resources/</b><br/>validators, pure rules, constants"]

  components -.->|"rendered by"| pages
  components --> services
  services -->|"HTTP"| routes
  pages --> server
  routes --> server
  routes --> core
  server --> core
  srv --> shared
```

Solid arrows mean "imports or calls". The bottom box is shared: browser code
imports it too.

**What to notice:** nothing under `components/`, `context/` or `services/`
imports a model, the database connection or `server/`. The only road from the
UI to the data is HTTP or a server component. This is a convention, not a lint
rule.

`services/` and `server/` look like duplicates and are not (T-140): one is how
the browser calls the API, the other is how the server reads data. `utils/` is
two things sharing a folder: `utils/lib/auth.ts` and `utils/models/` are core,
the rest are helpers from before `lib/` existed.

Two places where the code is not there yet:

- Most route handlers still query Mongoose themselves instead of going through
  `server/` (T-30).
- Several client components call `fetch('/api/...')` directly instead of using
  `services/`.

## 4. Data model

```mermaid
erDiagram
  User |o--o| Seller : "owns"
  Seller ||--o{ Product : "publishes"
  Seller ||--o{ Schedule : "opens at"
  Seller ||--o{ SellerAudit : "is decided in"
  Seller ||--o{ Order : "receives"
  User ||--o{ Order : "places"
  Product |o--o{ Report : "is reported in"
  Seller |o--o{ Report : "is reported in"

  User {
    string clerkId UK "link to Clerk"
    string email
    string role "buyer, seller, admin"
    ObjectId sellerId UK "optional"
  }
  Seller {
    ObjectId userId
    string businessName
    number phoneNumber "WhatsApp"
    string university
    boolean approved "set by an admin"
    boolean paused "set by the seller"
    boolean availability "written by the cron"
    date availabilityOverrideUntil
  }
  Product {
    ObjectId sellerId
    string name
    number price
    string section "antojos, marketplace"
    string[] category
    string[] images "ImageKit URLs"
    boolean availability "seller switch"
  }
  Schedule {
    ObjectId sellerId
    number day "1 Mon to 7 Sun"
    string startTime "HH:MM, Bogota"
    string endTime
  }
  SellerAudit {
    string actorClerkId
    string action "approve, reject"
    ObjectId sellerId
    object previousState
    object newState
    string reason
  }
  Report {
    string targetType "product, seller"
    ObjectId targetId
    string reporterClerkId "null if anonymous"
    string reason
    string status "only open today"
  }
  Order {
    ObjectId buyerId
    ObjectId sellerId
    object[] lineItems "name, price copied"
    string status
    object[] history
  }
```

**What to notice:**

- **`clerkId` is the join between Clerk and MongoDB**, never the email, which
  can change (T-12c). A `User` is created by Clerk's webhook, not by a sign-up
  handler here.
- **`User.role` can say `admin`, but nothing trusts it for that.** Admin rights
  are read from Clerk's metadata (`src/utils/lib/isClerkAdmin.ts`, T-104).
- **`SellerAudit` is append-only.** The schema throws on every update and delete
  path, so app code cannot rewrite history (T-155).
- **`Order` is a model without a writer.** The state machine and the seller
  panel that reads it exist; nothing creates an order yet (T-40, T-144).
- **One trap:** `Product.sellerId` stores a `Seller` id, although the schema
  still declares `ref: 'User'`. Queries name the model explicitly when they
  populate it.

Two collections stand alone and are not drawn: `Pqrs` (the complaints form) and
`RateLimit` (request counters that expire by themselves, T-154).

## 5. Flows

### Publishing a product with a photo

```mermaid
sequenceDiagram
  actor S as Seller
  participant B as Browser
  participant A as API routes
  participant K as ImageKit
  participant M as MongoDB

  S->>B: pick a photo
  B->>B: shrink it if over 4 MB
  B->>A: POST /api/images
  A->>M: count against the rate limit
  A->>A: check session, resize to 800 px
  A->>K: upload, tagged with the uploader
  K-->>A: url, fileId
  A-->>B: url, fileId
  S->>B: submit the form
  B->>A: POST /api/products with the image URLs
  A->>M: count against the rate limit
  A->>M: find the User by clerkId
  A->>A: validate the body with Zod
  A->>M: save, with sellerId from the session
  A-->>B: 201
```

**What to notice:** the photo is uploaded when it is picked, before the product
exists. That makes the form feel fast, and it is why each file carries an
uploader tag: until a product references it, the tag is the only proof of who
may delete it. The cost is that an abandoned form leaves a file behind (T-117).

The browser shrinks large photos because Vercel rejects request bodies over
4.5 MB before any of this code runs (T-124). `sellerId` never comes from the
body, so a seller cannot publish under another name.

### Deciding "available now"

```mermaid
flowchart TB
  on{{"Product switched on?"}}
  override{{"Override still running?"}}
  slot{{"Inside a slot now, Bogota time?"}}
  has{{"Any schedule at all?"}}

  off["Not available"]
  available["Available"]
  closed["Closed, opens Tue 6:38"]
  unknown["Ask for hours"]

  on -->|"no"| off
  on -->|"yes"| override
  override -->|"yes"| available
  override -->|"no"| slot
  slot -->|"yes"| available
  slot -->|"no"| has
  has -->|"yes"| closed
  has -->|"no"| unknown
```

**What to notice:** this is computed on every read from the schedule, not from a
stored flag, so a product's badge never waits for a cron. The rule lives in one pure function,
`src/lib/store-availability.ts`. The listing filter repeats it as a MongoDB
query (`src/server/products/availableSellers.ts`), because you cannot paginate
by something you only compute afterwards; an integration test keeps the two in
agreement (T-122, T-123).

The override lets a seller open outside their schedule for up to 6 hours. It is
a timestamp, not a switch, so it cannot be forgotten in the "open" position
(T-83).

The cron applies the "override or slot" half of the rule and stores the answer
in `Seller.availability`, which only the badges about a seller read. Those can
lag by one cron interval, and a seller with no schedule shows as not available there.

### From registration to approval

```mermaid
sequenceDiagram
  actor S as Seller
  actor D as Admin
  participant A as API routes
  participant C as Clerk
  participant M as MongoDB

  S->>C: sign up
  C->>A: webhook user.created
  A->>M: create User with clerkId
  S->>A: POST /api/sellers
  A->>M: create Seller, approved = false
  A->>M: link it to the User, role = seller
  Note over S,M: Out of the public listings until an admin decides
  D->>A: PATCH /api/sellers/admin/:id
  A->>C: is this user an admin?
  C-->>A: yes
  A->>M: set approved, get the previous value back
  A->>M: append a SellerAudit record
  A-->>D: updated seller
```

```mermaid
stateDiagram-v2
  direction LR
  state "Not approved" as Pending
  state "Listed" as Listed
  state "Paused" as Paused

  [*] --> Pending : registers
  Pending --> Listed : admin approves
  Listed --> Pending : admin rejects
  Listed --> Paused : seller pauses
  Paused --> Listed : seller resumes
  Paused --> Pending : admin rejects
```

**What to notice:** "never reviewed" and "rejected" are the same value,
`approved: false`. Only the audit trail tells them apart, which is a good part
of why it exists. A rejection needs a reason; an approval does not. `paused` is
a separate flag that belongs to the seller, so approving a paused store does not
reopen it.

The update and the read of the previous value are a single atomic operation, so
two admins acting at once cannot record a wrong "before". The audit record is
written after the change, without a transaction: if that write fails the
decision stands and an error is logged (T-155).

`approved` can only be set by this route. The seller's own profile update
ignores the field (T-105), and "listed" has one definition, shared by the
product listing, the seller listing and the sitemap
(`src/lib/public-visibility.ts`).

## 6. Delivery pipeline

Most changes here are written by AI agents. The pipeline is built so that they
can move quickly up to a line only a human crosses.

```mermaid
flowchart TB
  subgraph agents["Agents work here"]
    direction LR
    task["ROADMAP task"] --> branch["agent/t-xx<br/>branch"] --> pr["Pull request"]
    pr --> ci{{"CI green?"}}
    ci -->|"no"| branch
    ci -->|"yes"| ad["agent/develop"]
  end

  subgraph people["A person decides"]
    direction LR
    review{{"Reviews<br/>the batch"}} --> dev["develop"] --> release{{"Releases"}} --> main["main"] --> prod(["Vercel<br/>production"])
  end

  agents ==>|"promotion pull request"| people
```

**What to notice:** the line between the two boxes. An agent may merge its own pull request
into `agent/develop`, but the promotions to `develop` and `main` are opened as
separate pull requests and merged by a person.

- **`quality`** runs lint, a dead-code check, type checking, tests and a build:
  the same `npm run verify` as on a laptop. **`e2e`** (Playwright) and
  **`lighthouse`** (performance and accessibility budgets) run as separate jobs.
- `develop` and `main` are protected and require `quality`, for administrators
  too. On `agent/develop` the same rule is a written instruction in
  [`CLAUDE.md`](../../CLAUDE.md), not a GitHub setting.
- Every branch gets a Vercel preview against the development database.
- Scheduled workflows only run from `main`, so a new one does nothing until it
  has passed both human steps.

## 7. Known gaps

What a reviewer would find anyway:

| Gap | Consequence | Entry |
|---|---|---|
| The root layout renders its content only once Clerk has loaded | The HTML sent by the server is a loading shell. Titles and link previews work; anything that reads the body without JavaScript sees nothing, and first paint waits on a third-party script | T-163 |
| Listings load from the browser | An extra round trip before the first product appears | T-31 |
| Nothing creates an `Order`, and the WhatsApp click is only an analytics event | The seller panel has nothing to show, and the product's one conversion is not in our data | T-40, T-144 |
| One Clerk instance and one ImageKit account for every environment | Development and production share accounts and photos | T-64, T-118 |
| Production runs on a Clerk *development* instance | A production instance requires a domain the project no longer owns | T-64 |
| Sentry is wired but not switched on | Errors are only in Vercel's logs | T-60b |
| Backups exist, but a restore has never been rehearsed | They are unproven | T-157 |
| Next.js 14 is behind the current major version | The upgrade is planned as its own task | T-178 |
