# T-212 · Store name and price on the product card

Findings 2 and 14 of [T-209](../t-209/README.md). Rendered from the real list and
the compiled `public/css/main.css`, with the site's font, in the sandbox's
Chromium. The router, the API and the page's header were stand-ins (no Clerk keys
there), so these are not screenshots of the running app. The products are made up:
long names, every status, and a price of zero.

- `list-390.webp`: before, now, and now in dark mode.
- `list-360.webp`, `list-1440.webp`: now, light and dark.
- `store-390.webp`: a store's own page, before, now and dark. No store name there.

## Measured

| | Before | Now |
| --- | --- | --- |
| Card height, at 360, 390 and 1440px | 112px | 112px |
| Price | 12px, 500 | 16px, 700 |
| Status | 10px | 12px |

The height is the same, so as many cards fit on a 390x844 screen as before: three
whole ones and part of the fourth, counting from where the first card starts in
the `antojos-phone` baseline (y = 396).

Contrast of each text on its painted background (minimum 4.5:1):

| Text | Light | Dark |
| --- | --- | --- |
| Store | 7.66 | 8.97 |
| Category (unchanged) | 4.59 | 4.68 |
| Price | 14.68 | 13.44 |
| Available | 5.38 | 7.59 |
| Unavailable | 5.45 | 6.76 |
| Closed now | 5.16 (was 3.23) | 6.57 |
| Ask for the timetable | 5.01 | 5.90 |

The longest status ("Cerrado ahora · abre mié 20:00") takes 205px. Under 390px the
photo is 96px wide instead of 128px to make room for it. It fits from 360px up, for
every day in both languages; at 320px it is up to 13px wider than its pill.
