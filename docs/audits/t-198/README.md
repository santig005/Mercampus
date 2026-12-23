# T-198 · The seller's forms keep and report what is typed

Rendered at 390px in both themes from the real components and the compiled
`public/css/main.css`, in the sandbox's Chromium. Clerk's data, the router and
the API were stand-ins (no keys there), so these are not screenshots of the
running app. The font is a fallback, and the flag beside the phone is blank only
because of how this harness bundles SVG files.

- `add-product-and-register.webp`: the add form, what it says when sent empty,
  and the register form with no university chosen.
- `register-errors.webp`: the rest of the register form, and what it says when
  incomplete, in Spanish and in English.
- `edit-product.webp`: saving without a name, and the question before deleting.
- `edit-profile.webp`: a failed availability change, then also a failed save.

## Checked in that browser with real keys

- Name, price and description typed during a delayed upload reached the request
  with the photo. `12 brownies "ricos"` kept its space and its quotes.
- In English, a saved phone shows as `(300) 123-4567`, and a retyped one is valid.
- Delete dialog: focus starts on Cancel, Tab never reaches the page behind,
  Escape sends nothing and returns to the button, confirming sends one `DELETE`.
- After a failed save the message is on screen and the typed name is still there.
