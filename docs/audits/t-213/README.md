# T-213 · Readable small text, titles and the 404 page

Findings 13, 14, 15 and the first half of 8 of [T-209](../t-209/README.md).

The app was built twice, before and after, and photographed in the sandbox's
Chromium. Clerk, the database and the API were stand-ins, and the photos are
drawings, so these are not screenshots of the deployed app.

- `text-390.webp`, `text-1440.webp`: the screens whose text changed.
- `not-found.webp`, `not-found-1440.webp`: the 404 page, in Spanish and under `/en/`.
- `hours.webp`: one row of the timetable at 768, 1024 and 1440px, with a 12-hour clock.
- `schedule.webp`, `schedule-390.webp`: the whole timetable screen.

## Contrast

Measured on the painted colours, minimum 4.5:1. All text under 18px was measured on 23
screens at 390 and 1440px in both themes, plus the pop-ups for product, store, report,
rejection and history, and the menu.

| Text | Light before | Light now | Dark before | Dark now |
| --- | --- | --- | --- | --- |
| Slogan on the store card | 2.02 | 5.18 | 4.17 | 5.98 |
| "Cerrado ahora", store card (10px, now 12px) | 3.24 | 5.16 | 6.51 | 6.51 |
| "Cerrado ahora", store page (10px, now 12px) | 3.07 | 4.89 | 6.51 | 6.51 |
| "Cerrada, abre…", the seller's screens | 3.24 | 5.16 | passed | passed |
| Approval message | 2.67 | 6.98 | 2.67 | 6.98 |
| Its WhatsApp button | 2.28 | 5.02 | 2.28 | 5.02 |
| Current language, "Español" | 3.35 | 4.88 | passed | passed |
| Description of a product or store | 3.91 | 4.84 | passed | passed |
| Timetable headings | 3.94 | 5.40 | 5.66 | 7.19 |
| Orange buttons of the landing and the game | 2.80 | 6.64 | 2.80 | 6.64 |

At 320px the store card's photo is 76px wide instead of 96px, so the longest status fits.

## Still under 4.5:1

Each is in a file another task was changing.

| Text | Contrast | File |
| --- | --- | --- |
| Slogan on the store's page and pop-up | 2.28 light | `SellerPage.jsx`, `SellerModal.jsx` (T-215) |
| Links "Recupérala", "Crea una", "Inicia sesión" | 2.67 light | `SignInForm.jsx`, `SignUpForm.jsx` (T-217) |
| Placeholder of the category select | 4.06 light | `useReactSelectTheme.js` (T-217) |
| "Visible" / "En pausa" | 2.11 light / 2.90 dark | `EditSellerForm.jsx` (T-188) |
| "Aprobado" / "Pendiente" | 3.00 / 2.74, both themes | `admin/sellers/page.jsx` (T-188) |
| "Universidad:" | 4.32 light | `admin/sellers/page.jsx` (T-188) |
| Letter counter when rejecting a seller | 4.03 light | `RejectSellerDialog.jsx` (T-188) |

`text-orange-700 dark:text-primary/90` fixes the slogans and the links; the `TONES` of
`AvailabilityBadge.jsx` fix the states.

Not measured: text over a picture or a gradient, and the password recovery screens.

## The 404 page

When a page calls `notFound()`, Next drops the HTML it was rendering and sends an empty
document that the browser fills in. The theme script was part of what was dropped, and a
`<script>` created in the browser does not run. `useServerInsertedHTML` puts it in that
document too. With the page's scripts held back, a dark visit now paints `rgb(18,18,18)`
where it painted white.

`global-not-found.js` was not used: it is experimental and only covers addresses with no
page, not a product that is gone.
