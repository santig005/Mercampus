# T-210 · Small leftovers

Rendered at 390px in both themes from the real components and the compiled
`public/css/main.css`, in the sandbox's Chromium. Clerk, the router and the API
were stand-ins (no keys there), so these are not screenshots of the running app,
and the font is a fallback.

- `photos-and-list.webp`: a failed upload, the form waiting for a photo that is
  being removed, and the seller's product list after a failed load.
- `borders-selects.webp`: add product, before and after, light and dark.
- `borders-university.webp`: edit profile, before and after, light and dark.

## Edge contrast against the page

Painted colours, composited on a canvas. The minimum is 3:1 (WCAG 1.4.11).

| Control | Light before | Light now | Dark before | Dark now |
| --- | --- | --- | --- | --- |
| Section and category selects | 1.25 | 3.49 | 1.11 | 4.95 |
| University selector, one chosen (was orange) | 2.80 | 3.49 | 5.93 | 4.95 |
| Text fields (unchanged) | 1.66 | 1.66 | 1.68 | 1.68 |

The text fields' own border is under 3:1, so the selects use the photo tile's
border (`base-content` at 55%) instead of theirs.
`tests/e2e/signed-in/seller-forms-contrast.spec.js` measures the first two on
the real app.
