# T-217 · Form fixes

390px, both themes, in the sandbox's Chromium.

- `code-boxes.webp`: the boxes of the emailed code, before and after, right after
  one input event with `123456` (what a phone's keyboard sends). The built app,
  with a stand-in for Clerk's script.
- `photo-removed.webp`: edit product, before and after removing a photo. The real
  component and CSS with stand-ins for Clerk, the router and the API, so not the
  running app, and the font is a fallback.

## Edge contrast of the boxes against the page

Painted colours, measured on the built app. The minimum is 3:1 (WCAG 1.4.11).

| Screen | Light before | Light now | Dark before | Dark now |
| --- | --- | --- | --- | --- |
| Sign-up | 1.25 | 3.49 | 1.11 | 5.81 |
| Password recovery | 1.18 | 3.28 | 1.11 | 5.81 |

`tests/e2e/auth-code.spec.js` measures them in CI.
