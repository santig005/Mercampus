# T-195 — Product walkthrough: what to improve next

Audit of `agent/develop` at `8b82e3e`, 2026-12-23. No application code changed.
25 findings: 19 ready now, 4 for the owner, 2 not worth it. Inside each group
they are ordered by impact for effort.

## How it was checked

The real components were bundled with the compiled CSS and the real
`messages/*.json`, and opened in Chromium. Clerk, the Next router and every
`/api` answer were stand-ins with sample data. 17 screens were rendered at 360,
390 and 1280px in both themes, and in both languages except the three
Spanish-only ones (admin x2, PQRS): 186 images. I looked at 30 of them, at least
one per screen, and measured clipped elements on all 186.

**Proven** below means I reproduced it that way. **Read** means it comes from the
code only. File references are to the commit above.

Problems already covered by open PRs #443, #445 and #447 are left out: double
submit, overlapping photo tiles, the product list's switches, schedule loss,
badges and button styles. Those PRs touch many of the same files, so **merge
them first**; line numbers will move.

## Ready now

| # | What the person experiences | Evidence | Sure | Effort | Impact | In ROADMAP? |
|---|---|---|---|---|---|---|
| R1 | A seller picks a photo and keeps typing while it uploads. When it finishes, everything typed meanwhile is forgotten, yet still shown. Saving says the name is missing | Proven on add product and register: the field showed `Brownie`, the request sent `"name":"","price":""`. Text typed after the upload was kept. `add/page.jsx:133`, `register/page.jsx:74`; same pattern read in `EditProductForm.jsx:91`, `EditSellerForm.jsx:79` | High | S | High | No. T-135 is about page reloads |
| R2 | A seller using English cannot save their profile: the phone shows empty and is required. The price is also not formatted | Proven: phone `""` and 0 requests in `/en`; `(300) 123-4567` and 1 request in Spanish. `InputFields.jsx:37,40,154` decides by looking for "Teléfono" and "Precio" in the label | High | S | High | No |
| R3 | Registering without touching the university is refused with `university: Invalid option: expected one of...`, in English. A product with no photo gets `images: Too small: expected array to have >=1 items` | Proven: the form sends `university: ""`; both messages come from the real validators. `register/page.jsx:30,173`, `validators/seller.ts:28`, `validators/product.ts:54` | High | S | High | No. T-119 and T-134 only made the errors visible |
| R4 | If a product fails to load, the page shows no name, `$ NaN` and a WhatsApp button with no phone number. Offline it spins forever. The seller page spins forever too | Proven: product with a 500 and with a dropped request, seller with a 500. `ProductPage.jsx:41`, `SellerPage.jsx:43,67` | High | S | High | No. T-90 fixed unknown ids only |
| R5 | If saving the profile fails, the whole form is replaced by one line of text and the edits are gone. If the availability switch fails, it stays in the wrong position | Proven: 0 fields left; the switch read "off" after the save failed. `EditSellerForm.jsx:83,159` | High | S | High | No |
| R6 | Signing in with a bad connection leaves the button busy forever and says nothing | Proven: `Cannot read properties of undefined (reading '0')`, button disabled. `SignInForm.jsx:96`; same pattern read in `SignUpForm.jsx:116,187`, `ForgotPassword.jsx:135,173` | High | S | High | No |
| R7 | When the listing fails to load, it says "No se encontraron productos", exactly as if there were none. No way to retry. If a later page fails, the list just ends | Proven, products and sellers. `ProductGrid.jsx:187,232`, `SellerGrid.jsx:46`; read in `SellerProductsBySection.jsx:25` | High | M | High | No |
| R8 | "Eliminar Producto" sits beside "Guardar" and deletes at once, with no question and no undo | Proven: one tap sent the `DELETE`. `EditProductForm.jsx:94,263` | High | S | High | Audit F31 only, no task |
| R9 | With a keyboard, a seller cannot add a photo, so cannot publish at all. They cannot choose a university either, so cannot register | Proven: the file input is `display:none`; the university options are plain `<li>` that Tab skips and Escape does not close. `ImageGrid.jsx:156`, `UniGraphicSelector.jsx:47` | High | M | High | No |
| R10 | With a keyboard, a buyer cannot open any product or seller from a list. After closing a product, focus goes back to the top of the page | Proven on the product list: Tab goes from "Ordenar" past all 12 products; focus after closing is `BODY`. `ProductGrid.jsx:292`; same markup read in `SellerProductsBySection.jsx:84`, `SellerGrid.jsx:89` | High | M | High | T-98 fixed only the seller's own list |
| R11 | Someone who taps "Quiero ser vendedor" and signs in lands on the listing, not on the form they asked for | Proven: with `redirect_url` in the address, sign-in goes to `/antojos`. `SignInForm.jsx:86`; read in `SignUpForm.jsx:176` | High | S | Medium | No. T-99 assumes it works |
| R12 | On phones, long names run past the edge of the card, and at 360px past the screen, without "..." | Proven: the text box ends at 392px on a 360px screen, and at 400 on 390. Fixed `w-60` in `ProductCard.jsx:45`, `SellerCard.jsx:25` | High | S | Medium | No |
| R13 | One failed approval makes the admin's whole seller list disappear. The approval switches have no name for a screen reader | Proven: 2 sellers before, 0 after. `admin/sellers/page.jsx:114,212,278` | High | S | Medium | No. T-95 is only to audit the screen |
| R14 | On the product page, the last row of the schedule stays under the contact bar even when scrolled to the end | Proven at 360 and 390px with five days: the row ends 28px below the top of the bar. `ProductPage.jsx:117` | High | S | Medium | No |
| R15 | After choosing "Galletas" and pressing Back, the list shows everything but "Galletas" stays lit. A reload filters again | Proven. `CategoryGrid.jsx:27` reads the address only once | High | S | Medium | No |
| R16 | After sending a PQRS, the form still shows the text, but it is empty inside. Sending again sends a blank request | Proven: the second request had `"description":""`. `InputFields.jsx:34` never follows its `value` | High | S | Low | No |
| R17 | With a keyboard, the menu button does nothing. The menu opens from an invisible control that comes first on the page | Proven: Space on the hamburger left it closed; Space on the hidden checkbox opened it. `Hambtn.jsx:10` | High | M | Medium | Noted as open in T-93 (F6), no task |
| R18 | The form error message does not receive focus, Escape does not close it, and no field is marked as wrong. The admin's reject dialog also ignores Escape and lets Tab leave | Proven: focus on `BODY`, 0 `aria-invalid`. `FormErrorModal.jsx:17`, `RejectSellerDialog.jsx:37` | High | M | Medium | No. Audit F36 is related |
| R19 | "Ana María Gómez Pérez" is registered as Ana María; both surnames are lost | Proven: sent `firstName: Ana, lastName: María`. `SignUpForm.jsx:99` | High | S | Low | No |

![R1 to R4](seller-and-product.webp)

![R5, R12, R13, R14, R15](states-and-layout.webp)

In R1 and R3 the server's answer in the picture is a sample that repeats the real
validator's messages; the requests are the ones the forms really sent.

## Needs the owner's decision

| # | What happens | Evidence | Effort | Impact | The decision |
|---|---|---|---|---|---|
| O1 | A rejected seller is told they are "en proceso de aprobación". They never see the reason and cannot edit anything. The admin cannot reject a new application: the only control on a pending one approves it | Proven: the profile page sends them to `/approving`, which has no edit link; one tap on a pending seller sent `approved: true`. `SellerContext.jsx:113`, `admin/sellers/page.jsx:83`. T-155 stores the reason; no task covers showing it | L | High | Add a "rejected" state, show the reason, and let the seller fix and resend? It adds a stored state, so existing sellers must be considered |
| O2 | Tapping "Disponibles ahora" shows only what is **not** available, because both options start selected and a tap turns one off | Proven: the tap requests `availability=unavailable`. `ProductGrid.jsx:142`. "Both on by default" was agreed in T-123; the effect of the first tap was not discussed there | S | High | Recommended: the first tap shows only what was tapped, and tapping it again shows all |
| O3 | A category chosen days ago silently filters the next visit, and is added to links shared by others | Proven: opening `?product=arepa` became `?product=arepa&category=Bebidas`. `CategoryGrid.jsx:36` | S | Medium | Recommended: do not remember the category between visits. Someone chose this feature, so ask first. Decide before R15 |
| O4 | A product can cost zero and shows `$ 0` | Proven on screen; the rule is `nonnegative()` in `validators/product.ts:47` | S | Low | Are free items allowed? If yes, show "Gratis"; if no, require at least 1 and check existing products first |

## Not worth it now

| # | What happens | Why not |
|---|---|---|
| N1 | Changing language drops the current search and filters (proven: the link is just `/en/antojos`) | Rare, and easy to redo. Fix it if someone is already editing `LocaleSwitcher.jsx` |
| N2 | The sort order is lost on reload (`ProductGrid.jsx:97`, read) | T-70 left it out of the address on purpose, and one tap restores it |

## Contracts for the first ten

For all: start after #443, #445 and #447 are merged. Add the test first and see
it fail. `npm run verify` passes, and any visible change has a screenshot at
390px in both themes. New text goes in both `messages/es.json` and `en.json`.
Component tests can follow `tests/unit/seller-register-page-errors.test.jsx`.

**R1 · Keep what is typed while a photo uploads**
- Files: `product/add/page.jsx`, `sellers/register/page.jsx`, `EditProductForm.jsx`, `EditSellerForm.jsx`.
- Done when: every state update in the four forms starts from the current state (`setX(prev => ...)`), including the image handlers.
- Verify: a test per form with a delayed upload: type during it, submit, and check the request holds both text and photo.

**R2 · Phone and price fields work in any language**
- Files: `InputFields.jsx`.
- Done when: phone formatting depends on `type='tel'` and price formatting on `name='price'`, never on the label; the price field has `inputMode='numeric'`; the "@" for Instagram depends on `name`.
- Verify: render the profile form in English with a saved phone: it is shown and the form is valid. A price typed as `7000` reads `$ 7.000` in both languages.

**R3 · Form errors a seller can act on**
- Files: `sellers/register/page.jsx`, `product/add/page.jsx`, `EditProductForm.jsx`, `validators/seller.ts`, `validators/product.ts`, `messages/*.json`.
- Done when: registering without a university is stopped in the form with a clear message, and none is preselected; the validators have a Spanish message for `images` and `university`; error lists show the field's label, not its code name; required fields are marked; on English pages the empty-field cases read in English.
- Verify: unit tests on both validators; component tests submitting each empty field in both languages.

**R4 · A failed product or seller page says so**
- Files: `ProductPage.jsx`, `SellerPage.jsx`, `messages/*.json`.
- Done when: a 500 or a dropped request shows a message with "Reintentar" and a way back; no price, contact, share or report control is shown without data; retry works.
- Verify: tests for 500, dropped request, and success after retry, on both pages.

**R5 · A failed profile save keeps the form**
- Files: `EditSellerForm.jsx`, `messages/*.json`.
- Done when: the error appears above the form with `role='alert'` and every value stays; a failed availability change returns the switch, and the shared seller state, to the real value and says so.
- Verify: tests with a rejected `updateSeller` for the save and for the switch.

**R6 · Sign-in, sign-up and recovery survive a network failure**
- Files: `SignInForm.jsx`, `SignUpForm.jsx`, `ForgotPassword.jsx`, `messages/*.json`.
- Done when: an error without `errors[0]` shows a "revisa tu conexión" message and frees the button; an unknown error never prints JSON; a sign-in that ends in any state other than `complete` also shows a message.
- Verify: tests with Clerk's hooks mocked: `TypeError`, unknown code, and an incomplete status.

**R7 · A failed list is not an empty list**
- Files: `ProductGrid.jsx`, `SellerGrid.jsx`, `SellerProductsBySection.jsx`, `messages/*.json`.
- Done when: a failure shows its own message with "Reintentar"; a failed later page keeps the products already shown and offers retry; a true empty list keeps today's text. The message is announced to screen readers.
- Verify: tests for failed first page, failed second page, retry, and empty.

**R8 · Ask before deleting a product**
- Files: `EditProductForm.jsx`, `messages/*.json`; a small dialog in `components/modals/` if needed.
- Done when: the button opens a native `<dialog>` with `showModal()` that names the product; Cancel is focused first; Cancel and Escape send nothing and return focus to the button.
- Verify: test that no `DELETE` is sent before confirming and exactly one after.

**R9 · Add a photo and choose a university with the keyboard**
- Files: `ImageGrid.jsx`, `UniGraphicSelector.jsx`, `messages/*.json`.
- Done when: the file input is focusable (visually hidden, not `display:none`) with a name and a visible focus ring; each remove button names its photo; the university control has a name and works with arrows, Enter and Escape (a native `<select>` is enough). The header uses the same control and must still work.
- Verify: Playwright, keyboard only, in `tests/e2e/keyboard-nav.spec.js` for the header, and in `tests/e2e/signed-in/` for the photo.

**R10 · Open products and sellers with the keyboard**
- Files: `ProductGrid.jsx`, `SellerProductsBySection.jsx`, `SellerGrid.jsx`; `ProductCard.jsx` and `SellerCard.jsx` if needed.
- Done when: each card is one focusable link or button named after the product or seller; Enter opens the same dialog as a click; closing it, with Escape or the button, returns focus to that card. If it is a link, a normal click still opens the dialog. `ProductCard` is already inside a link in the seller's own list: do not nest controls.
- Verify: extend `keyboard-nav.spec.js`; `modal-stack.spec.js` still passes.

### Which cannot run at the same time

| Shared file | Contracts |
|---|---|
| `product/add/page.jsx`, `sellers/register/page.jsx` | R1, R3 |
| `EditProductForm.jsx` | R1, R3, R8 |
| `EditSellerForm.jsx` | R1, R5 |
| `ProductGrid.jsx`, `SellerGrid.jsx`, `SellerProductsBySection.jsx` | R7, R10 |
| `messages/*.json` | R3 to R9: small additions, easy to merge |

A safe order: **R1, R2, R4, R6, R7, R9** together; then **R3, R5, R10**; then
**R8**. Among the later ones, R11 and R19 share files with R6, R12 with R10, R14
with R4, R16 with R2, R15 with O3, and O2 with R7 and R10. R11 must accept only
addresses on our own site.

## Not seen or tested

- The running app: there are no Clerk keys here and MongoDB could not be
  downloaded. Real sign-in, middleware redirects, server rendering, uploads and
  database behaviour were not exercised. R11 relies on the `redirect_url` that
  T-99 describes.
- The stand-in router copies Next's rule of not adding a repeated address to the
  history, but R15 is still worth confirming in the e2e suite.
- No real screen reader: roles, names, focus and live regions were inspected.
- `/marketplace`, the forgot-password screen, the sales panel, the 404 page and
  the game were not rendered. The first four were read; the game was not.
- No real phones.
- This was not a security review.
