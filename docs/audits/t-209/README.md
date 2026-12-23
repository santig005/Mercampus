# T-209 — Second walkthrough: what to improve next

Audit of `agent/develop` at `31ac2a3`, 2026-12-23. No product code changed.

## What works well now

- **Contact is quick:** one tap from a shared product link, three from the landing page, no account needed.
- **Failures are honest:** lists, forms and switches say what went wrong, keep what was typed and can be retried.
- **The base is solid:** no sideways scrolling at any width, and dark mode holds everywhere I looked except the 404 page.

**R1 to R19 of [T-195](../t-195/README.md) are fixed.** I repeated them in the browser,
except R6, R11 and R19, which need a real login: their unit tests pass, but I did not
see them work. O1 to O4 are still open in T-202 and are not repeated here.

## Findings

Ordered by effect on a real student or seller. Size is S, M or L. **Owner** means it
changes what the product does and needs a decision.

![Searching "jugo mango", the list that contains Jugo de mango, and a university with no products](search-and-empty.webp)

**1. Search misses products that exist · S.** With "Jugo de mango" on sale, `jugo mango`
finds nothing. Neither do `brownies` (two are listed), `empanadas`, or the store name
`El Parche`. The student concludes nobody sells it.
- *Fix:* look for each word separately, ignore a final "s" or "es", and also match category and store.
- *Files:* `utils/lib/search.ts`, `server/products/listProducts.ts`.
- *Seen:* typed in the box, then ten searches by address.

**2. The list never says who sells each product · S.** "Is it real?" and "is it the one I
know?" are the first doubts, and the store appears only after opening the product.
- *Fix:* one line with the store's name, which the card already receives.
- *Files:* `ProductCard.jsx`.
- *Seen:* at four widths; the name is absent from the page text.

![Store list, product list, a seller switched off, and what the buyer sees at that moment](open-now.webp)

**3. "Mi disponibilidad" does not stop sales, and turns itself back on · M · Owner.**
(Images 3 and 4.) The seller turns it off, but their products still say "Disponible".
The next scheduled job turns the switch on again if the timetable says open. A seller
who went home keeps getting messages.
- *Fix:* replace it with "Cerrar por hoy", which really closes the products until tomorrow. It stores a new value, so consider existing sellers.
- *Files:* `EditSellerForm.jsx`, `sellers/products/edit/page.jsx`, `store-availability.ts`, `availableSellers.ts`, `sellerSchema.ts`.
- *Seen:* switched off twice, read the public list each time, then ran the job.

**4. The same store gets two different answers · S.** (Images 1 and 2.) At 10:30 La
Tardecita is "No disponible" in the store list, but its products say "Cerrado ahora ·
abre mié 14:00". A store with no timetable is "No disponible", yet its products count as
available. "No disponible" sounds final; "abre 14:00" brings people back.
- *Fix:* calculate the store's badge when it is read, as products do, instead of using a value saved every 10 minutes at best.
- *Files:* `api/sellers/route.ts`, `api/sellers/[id]/route.ts`, `getPublicSeller.ts`, `publicProduct.ts`, `SellerCard.jsx`, `SellerPage.jsx`, `SellerModal.jsx`.
- *Seen:* before and after the job, by day and at 22:00.

**5. Everybody starts in EAFIT, and an empty university is a dead end · M · Owner.** The
first visit never asks, though the landing page says step 1 is "Elige tu universidad".
With nothing to show, the page says "No se encontraron productos", like a failed search.
The app looks abandoned, or shows food the student cannot reach.
- *Fix:* ask once. When empty, say so by name and offer "Ver otra universidad" and "Quiero ser vendedor".
- *Files:* `UniversityContext.jsx`, `ProductGrid.jsx`, `messages/*.json`.
- *Seen:* with no saved choice, and with a university that has no test products.

![Waiting for approval, the sales panel, and the reports](seller-and-admin.webp)

**6. A new seller can do nothing while waiting, and nobody is told · M · Owner.** Adding
products, timetable and profile all lead back to "Entra más tarde", with no expected
time. The app does not tell the administrator that someone applied, or the seller that
they were approved. The moment of most enthusiasm is lost.
- *Fix:* let a pending seller prepare products and timetable (already hidden until approval) and state an expected time. Decide it with O1, which touches the same screen.
- *Files:* `SellerContext.jsx`, `sellers/approving/page.jsx`, the pages that call `useCheckSeller`.
- *Seen:* opened the three pages as a pending seller; the missing notices come from reading the code.

**7. Shared links show no price, and sometimes no product · S.** The preview is `Brownie de
chocolate · Mercampus`, description and photo. If someone copies the browser's address
after opening a product from the list (`/antojos?producto=…`), it is only `Mercampus` and
the logo. WhatsApp is where people arrive from, and price is the first question.
- *Fix:* title `Brownie de chocolate · $ 7.000`, store in the description, and the same preview for `?producto=`.
- *Files:* `lib/metadata.ts`, `getProductForMetadata.ts`, `antojos/page.jsx`, `marketplace/page.jsx`.
- *Seen:* in the page's preview tags, not in WhatsApp itself.

![Store page, product page and list at 1440px, and a product at 200% zoom](desktop.webp)

**8. On a laptop, sellers cannot read their hours and pages are stretched · M.** The
timetable shows `08:(`, with no AM or PM, so wrong hours can be saved unnoticed. The
store page ends in a grey band (also at 768px), photos are cropped to a strip, and the
list is one column of mostly empty cards that do not react to the mouse.

![The timetable editor at 1440px](schedule-hours.webp)

- *Fix:* widen the hour fields first (S). Then give both pages the centred width their pop-ups already have, and the list two or three columns.
- *Files:* `Schedule.jsx` (`md:w-24`), `SellerPage.jsx`, `ProductPage.jsx`, `ProductGrid.jsx`.
- *Seen:* light and dark. The hours are cut when the browser uses a 12-hour clock.

**9. The contact bar covers over half of a short screen · S.** It is always 236px: 28% of a
phone, but 61% of a phone on its side and 52% of a laptop at 200% zoom, where it hides
the product's name.
- *Fix:* keep only price and WhatsApp fixed; move "Recomendar" and "Reportar" into the page.
- *Files:* `ProductPage.jsx`, `SellerPage.jsx`, `ProductModal.jsx`, `SellerModal.jsx`.
- *Seen:* measured at four sizes.

**10. A product opened from the list cannot be reported · S.** "Reportar" exists only on the
page reached by a shared link, not in the pop-up, which is the usual way in.
- *Fix:* add it to both pop-ups, together with 9.
- *Files:* `ProductModal.jsx`, `SellerModal.jsx`.
- *Seen:* absent with the pop-up open, and in the code.

**11. The administrator cannot open or close a report · M · Owner.** A card shows a code
like `6b2b853f97d5…`: no name, link or button. Handled reports stay forever.
- *Fix:* show the name with a link (S). Then "Marcar como revisado", which needs a new stored state.
- *Files:* `admin/reports/page.jsx`, `api/reports/admin/route.js`, `reportSchema.ts`, `resources/reports.ts`.
- *Seen:* two test reports, with 0 links and 0 buttons.

**12. The sales panel always says zero · S · Owner.** Nothing in the app creates an order
(see T-144), so someone who sold all morning reads "Ventas $ 0".
- *Fix:* hide the link until there is something to count (improvement C).
- *Files:* `SideBar.jsx`.
- *Seen:* on screen, and in the code.

**13. The "not found" page is always white and in Spanish · S.** Old WhatsApp links end
here: a white flash in dark mode, and Spanish text under `/en/`.
- *Fix:* apply the saved theme here too, and move the text to `messages/*.json`.
- *Files:* `app/not-found.jsx`, `app/layout.jsx`.
- *Seen:* two addresses in dark mode; the theme is never set.

**14. The most useful text is the smallest and palest · S.** Status is 10px and price 12px,
under a 16px name. "Cerrado ahora" has a contrast of 3.2:1, the approval message 2.7:1
and slogans 2.0:1; small text needs 4.5:1. It is read outdoors, walking. The landing page
also keeps its animations for people who asked for less motion.
- *Fix:* price 16px, status 12px, darker tones, and `MotionConfig reducedMotion='user'`.
- *Files:* `main.css`, `AvailabilityBadge.jsx`, `SellerCard.jsx`, `sellers/approving/page.jsx`, `(landing)/page.jsx`.
- *Seen:* sizes read from the page; contrast calculated from the light-mode colours.

**15. Fourteen screens are all titled "Mercampus" · S.** Store list, login, sign-up, PQRS
and every seller and admin screen: tabs and history look the same, and a screen reader
does not say where you are.
- *Fix:* a title per page; client pages need a small layout file.
- *Files:* each route's `page.jsx` or `layout.jsx`, `messages/*.json`.
- *Seen:* titles read on 22 screens.

## Three improvements worth more than any fix

All three need the owner's decision.

**A. Say where.** The app never says where on campus the seller is; the prepared WhatsApp
message has to ask *"Podrías decirme dónde te encuentras?"* With ten minutes between
classes, that decides the purchase. *First version:* one optional field, "¿Dónde
entregas?" ("Bloque 38, primer piso"), shown on the card and the product.

**B. A "Hoy" screen for the seller.** An ordinary day is spread over products, profile and
timetable. *First version:* "Abrir ahora", "Cerrar por hoy" and a "Se acabó" button per
product at the top of "Editar mis productos". It absorbs finding 3 and starts T-145.

**C. Count the contacts.** A tap on WhatsApp is the only result this product has, and
sellers never see it. *First version:* save product, store and time, nothing about the
buyer, and show "12 personas te escribieron esta semana" instead of the empty panel. It
is T-144 with a visible reward.

## How it was checked, and what I could not look at

The real app was built and run with test data, with the clock at Wednesday 10:30 and at
22:00 in Bogotá. Clerk and MongoDB were stand-ins (a chosen test user, and an in-memory
substitute). I photographed 22 screens at 360, 390, 768 and 1440px, with dark at 390 and
1440 and English at 390, and looked at most of the images.

- **Production:** this environment blocks `mercampus.vercel.app`. All of this is `agent/develop`.
- **Seconds:** only taps were counted; a local server says nothing about campus Wi-Fi.
- Real login, sign-up and email codes, photo uploads, and the real database.
- WhatsApp's own drawing of a preview, and installing the app. The manifest and icons were only read, and look fine.
- Real phones, a real screen reader, and real sellers' photos and texts.
- The game, and `/marketplace` beyond its list.
