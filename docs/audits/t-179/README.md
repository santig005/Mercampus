# T-179 — an OS-dark first visit rendered half-dark

Each image is one phone viewport (390px) with the OS in dark mode and nothing
saved in `localStorage`. **Left: production on 2026-12-22. Right: this branch**,
`next build` against the seeded in-memory Mongo of `npm run test:e2e`.

| Screen | What was wrong |
|---|---|
| ![Landing](landing.png) | The hero stayed light on one side and faded into the dark canvas on the other. |
| ![Listing](antojos.png) | The titles were cream text on a near-white page: 1.16:1 (WCAG AA asks for 4.5:1). |
| ![Login](login.png) | The links under the form were black on dark brown. |

The first render of the fix still had two light leftovers that no assertion had
caught: the `body` showed through as white corners under the navbar, and the
loading screen was near-white. Both are fixed here, and the loading screen has
its own test.
