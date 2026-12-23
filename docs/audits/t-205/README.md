# T-205 · Seller forms, second pass

Rendered at 390px in both themes from the real components and the compiled
`public/css/main.css`, in the sandbox's Chromium. Clerk's data, the router and
the API were stand-ins (no keys there), so these are not screenshots of the
running app. The font is a fallback, and the flag beside the phone is blank only
because of how this harness bundles SVG files.

- `uploading.webp`: the four forms while a photo uploads: add product, register,
  edit product, edit profile.
- `switches.webp`: every switch after a failed change, and one (Café) waiting.
- `errors.webp`: the error dialog, and a missing category in both product forms.
- `schedule.webp`: a wrong row found by the form, and one named by the API.

A failed upload has no image of its own: its message is still the browser's
`alert()`, and afterwards the form looks as it did before the photo was picked.

## Edge contrast against the page

Painted colours, composited on a canvas. The minimum is 3:1 (WCAG 1.4.11).

| Control | Light before | Light now | Dark before | Dark now |
| --- | --- | --- | --- | --- |
| "+ Agregar" photo tile | 1.25 | 3.49 | 1.11 | 4.95 |
| "Abrir 1h / 2h / 4h", "Cancelar" | 1.12 | 4.15 | 1.04 | 7.28 |

`tests/e2e/signed-in/seller-forms-contrast.spec.js` measures it on the real app
(the tile and the "Abrir" buttons).
