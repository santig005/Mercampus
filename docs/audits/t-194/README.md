# T-194 · Buttons and form controls

Rendered from the real components and the compiled `public/css/main.css` in the
sandbox's Chromium, with Clerk, the router and the API stubbed (no keys there).
These are not screenshots of the running app.

- `before-sheet-*` / `after-sheet-*`: every kind of button and field, 390px wide.
  States: normal, hover, focus-visible, active, disabled, loading.
- `screens-*`: four columns: before light, after light, before dark, after dark.
  - `phone-1`: login, login filled in, register, PQRS
  - `phone-2`: schedule, product edit, seller profile, product page
  - `phone-3`: listing controls, sidebar, report, share, seller list, form error
  - `desktop`: login, PQRS, schedule, product edit, product page, listing controls

## Measured contrast of the label (light / dark)

| Button | Normal before | Normal after | Hover before | Hover after | Disabled before | Disabled after |
| --- | --- | --- | --- | --- | --- | --- |
| Primary | 2.67 / 7.94 | 6.98 / 7.94 | 1.49 / 2.50 | 5.34 / 6.03 | 1.44 / 1.77 | 5.06 / 5.42 |
| Secondary | 3.97 / 7.99 | 14.68 / 13.44 | 1.43 / 2.45 | 12.20 / 9.69 | 1.44 / 1.77 | 5.06 / 5.42 |
| Default | 13.11 / 13.91 | 13.11 / 13.91 | 9.82 / 6.02 | 12.20 / 9.69 | 1.44 / 1.77 | 5.06 / 5.42 |
| Quiet (`btn-ghost`) | 14.68 / 13.44 | 14.68 / 13.44 | 9.82 / 6.02 | 12.09 / 9.25 | 1.44 / 1.77 | 5.06 / 5.42 |
| Danger | 3.24 / 3.66 | 4.53 / 4.53 | 3.24 / 3.66 | 6.06 / 6.06 | 1.31 / 1.23 | 5.06 / 5.42 |
| Category chip, selected | 2.09 / 4.38 | 11.49 / 8.31 | 2.09 / 4.38 | 12.20 / 9.69 | – | – |
| Availability chip, selected | 5.38 / 7.59 | 5.38 / 7.59 | 4.36 / 4.45 | 5.38 / 7.59 | – | – |

The sign-in icon in the navbar (orange on slate) is unchanged: 3.88 / 4.42, above
the 3:1 an icon needs.

## Touch area

Probed with `elementFromPoint` on an emulated 390px touch screen. Before, the
photo delete (24px, partly covered by the next photo), the small buttons (32px),
the switches (24px) and the university selector (38px) were under 44px. After,
every button and switch on the product edit, seller profile, listing and sidebar
screens answers over at least 44x44.
