# Visual regression suite (T-158)

Photographs the key screens and fails when one differs from its committed image
in `baselines/`. It exists because of T-100: a card rendered near-white on
white while every check was green.

| Test | Screen | Photographs |
| --- | --- | --- |
| landing | `/`, full page | `landing` |
| antojos listing | `/antojos` | `antojos` |
| marketplace listing | `/marketplace` | `marketplace` |
| product page | `/antojos/<id>` | `product` |
| seller page | `/antojos/sellers/<id>`, top and scrolled to its products | `seller`, `seller-products` |
| login | `/auth/login` | `login` |

Each one at 390x844 (`phone`) and 1280x900 (`desktop`), `light` and `dark`:
28 images, named `<photograph>-<phone|desktop>-<light|dark>.png`.

## When the `visual` job fails

1. Download the `visual-diff` artifact of the run. Each failure has its
   `-expected`, `-actual` and `-diff` image. A baseline that does not exist yet
   only has `-actual`.
2. **Not intended?** Fix the code.
3. **Intended?** Accept the new images and commit them, so the change is
   reviewed in the PR like any other file:

   ```bash
   gh run download <run-id> -n visual-new-baselines -D tests/visual/baselines
   git diff --stat -- tests/visual/baselines   # only what you meant to change
   git add tests/visual/baselines
   ```

   Look at every image first. The run's log prints each one's SHA-256.

CI never commits a baseline. **Only images made by the GitHub runner are valid:**
another machine draws text differently, so do not commit the result of
`--update-snapshots` from a laptop. For the same reason, upgrading Playwright
(it brings its own Chromium) or a new `ubuntu-latest` image can need new
baselines.

## Why it is stable

- **Data:** `scripts/visual.mjs` fixes the product order and keeps the store
  open with a far-future override, so no badge depends on the clock.
- **Year:** the landing's footer shows the current year; the spec rewrites it to
  2025 before the photograph.
- **Images:** ImageKit is never contacted. `images/*.svg` are our own drawings,
  one per seeded product plus the default seller logo.
- **Waits:** `settle.js` waits for finished states (Clerk ready, no spinner,
  fonts, decoded images, no running animation), never for a fixed time.
- **No retries and no masks.** If a run flakes, find the missing wait before
  touching `threshold` or `maxDiffPixels`.
