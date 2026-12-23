# T-144 — The seller's panel counts WhatsApp taps

At 390px, light and dark, 2026-12-23.

| Image | Shows |
| --- | --- |
| `panel.webp` | With taps (left pair) and without any in 30 days (right pair) |
| `sidebar.webp` | The side bar entry, renamed from "Panel de ventas" |
| `orders.webp` | The old sales block, which only comes back for a store with orders |

**How they were made:** the real components with invented numbers, rendered to
HTML with the CSS of a production build and the site's own font, in Chromium.
Not the running app: this environment has no Clerk keys. The top bar is missing
for that reason. The running panel is exercised in CI by
`tests/e2e/signed-in/whatsapp-contacts.spec.js`.
