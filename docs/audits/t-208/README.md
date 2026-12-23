# T-208 · What the public pages make a phone download

Measured on a production build of `agent/develop` at `31ac2a3`, and again with
this branch. KB are 1024 bytes; gzip is what travels.

    npx next build && node scripts/page-weight.mjs            # the tables
    node scripts/page-weight.mjs --inside                     # what is in each chunk

The script reads the manifests Next writes the `<script>` and `<link>` tags
from. The served HTML of these pages needs a real Clerk key, which the machine
that measured did not have. For `/`, a copy of the app without Clerk was served
and measured in Chromium too (see "The landing in a browser").

## JavaScript and CSS at first load

| Page | JS gzip before | after | | JS raw before | after |
| --- | ---: | ---: | ---: | ---: | ---: |
| `/` | 360.9 | 226.7 | -37% | 1144.4 | 736.1 |
| `/antojos` | 340.9 | 236.0 | -31% | 1081.5 | 766.1 |
| `/marketplace` | 340.9 | 236.0 | -31% | 1081.6 | 766.2 |
| `/antojos/<id>` | 334.8 | 229.9 | -31% | 1069.7 | 754.3 |
| `/antojos/sellers/<id>` | 334.9 | 230.0 | -31% | 1070.2 | 754.8 |
| `/antojos/sellers/list` | 334.5 | 229.6 | -31% | 1067.9 | 752.5 |
| `/auth/login` | 316.4 | 211.4 | -33% | 1008.2 | 692.8 |
| of which, in every page | 307.3 | 200.9 | | 980.6 | 661.6 |

CSS is one file for all of them: 123.2 KB raw, 20.1 gzip, unchanged.

Not in the table: Clerk's own script, which comes from Clerk's servers.

| Commit | What it saves at first load |
| --- | --- |
| Sentry after the page | ~105 KB gzip (315 raw) of JS, every page |
| Landing: animations apart | 29 KB gzip (93 raw) of JS, `/`; 17 of them arrive later |
| Landing: images when seen | 195 KB of images on a phone, `/` |
| Favicon | 89 KB, once per visitor |

## What was in the large chunks (before, KB raw)

| Chunk (gzip) | Pages | Contents |
| --- | --- | --- |
| 128.1 | every | react-dom 200, Next's router ~100, Sentry 82, web-vitals 9 |
| 37.8 | `/` | framer-motion 71, motion-dom 34, the page itself 20 |
| 35.8 | every | Next 126 |
| 27.7 + 16.7 | every | Sentry core 125 |
| 18.6 + 13.0 | every | Clerk's React package 95, swr 13 (Clerk uses it) |
| 11.8 | every | next-intl and its message formatter 39 |
| 11.1 | the app's pages | react-icons 21 (only the icons in use), side menu 5, university selector 3 |
| 10.3 | every | Clerk 11, auto-animate 7, our contexts and routing 5 |
| 9.2 | `/auth/login` | icons 9, "forgot password" 6, the form 3 |
| 7.5 | the app's pages | product and seller dialogs, carousel, share button |

react-select, the seller forms, the photo uploader and the admin screens are
already outside the public pages. Part of Next's own share was only there
because Sentry's Next.js package imports the old pages router.

## Fonts and local images

| Page | Font | Local images before | after |
| --- | ---: | --- | --- |
| `/`, phone (3x) | 37.1 | hero 150, mascot 45, logo 2 | logo 2 |
| `/`, desktop (1x) | 37.1 | hero 76, mascot 29, logo 1 | hero 76, logo 1 |
| `/antojos` | 37.1 | 9 category pictures, 44 | same |
| `/marketplace` | 37.1 | 3 category pictures, 13 | same |
| product, seller, seller list | 37.1 | none (photos are on ImageKit) | same |
| `/auth/login` | 37.1 | Microsoft logo 0.4 | same |
| favicon, every page | | 99 | 10 |

A phone downloaded the hero picture and never showed it: it is hidden below
1024px. The mascot is at the bottom of the page and now loads on the way there.

## The landing in a browser

The copy without Clerk, before and after the landing commit, with Sentry already
late in both. Phone at 4x CPU slowdown, 1.6 Mbps, 150 ms; three runs each.

| | Before | After |
| --- | --- | --- |
| Largest Contentful Paint | 924-976 ms | 688-724 ms |
| The animated line of the hero is fully visible | 4034-4186 ms | 3228-3271 ms |
| Layout shift | 0.014 | 0 |
| Pixels that differ, full page, phone and desktop | | 0 |

## Lighthouse on `agent/develop`, before

Three runs of the CI job (mobile emulation).

| Page | Performance | LCP | TBT | CLS |
| --- | --- | --- | --- | --- |
| `/antojos` | 60, 56, 60 | 5.5, 5.6, 5.7 s | 740, 1020, 720 ms | 0 |
| product | 81, 71, 78 | 4.0, 5.8, 5.3 s | 250, 290, 130 ms | 0 |
| seller | 69, 78, 77 | 5.2, 4.7, 5.1 s | 410, 210, 170 ms | 0 |
| `/antojos/sellers/list` | 79, 83, 80 | 3.7, 3.7, 4.7 s | 360, 240, 130 ms | 0 |
| `/marketplace` | 76, 77, 81 | 5.3, 5.6, 4.8 s | 210, 130, 80 ms | 0 |
| `/` (as `/about`) | 71, 67, 76 | 5.4, 5.2, 5.4 s | 310, 470, 170 ms | 0 |

Runs 51280898092, 51279245295, 51282055989. The job now prints the page's total
weight as well. It has no login page.

## Measured and left alone

| What | Would save (gzip) | Why not here |
| --- | ---: | --- |
| Clerk's texts for screens we never open (sign-in, organizations...), sent inside every page's HTML | 2.8 of 8.6 | A few KB |
| All of Clerk's texts for visitors who are not signed in: only the avatar menu uses them | 8.6 | The menu must still be in Spanish right after signing in without a reload; that needs a real Clerk to check |
| Messages of the forms and the landing, sent inside every page's HTML | 3.6 of 7.2 | A second provider in about 8 form routes, plus a test for missing keys |
| CSS of 12 daisyUI components that only match by a word in the code (`steps`, `stats`, `hero`...) | 1.3 | Not worth a list to maintain |
| Product, seller and photo dialogs loaded at the first press | under 7.5 | Needs a loading state in files T-204 just changed |
| "Forgot password" loaded on demand in the login | about 2 | Too small |
| Sentry's build flags to drop its tracing code | 3.5 | Tried: the bundler keeps most of it, and it is no longer in the first load |
| Landing as a Server Component | under 7 | The page's own code is 20 KB raw, but every animated block would move to a client file |
