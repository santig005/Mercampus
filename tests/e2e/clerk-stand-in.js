// T-217: replaces Clerk's script in the browser, to decide when it is ready and
// to reach the steps that would need a real email. The server keeps the real one.
function standIn() {
  const answered = { status: 'missing_requirements' };
  window.Clerk ??= {
    loaded: false,
    client: {
      signIn: { create: async () => ({ status: 'needs_first_factor' }) },
      signUp: {
        create: async () => answered,
        prepareEmailAddressVerification: async () => answered,
        attemptEmailAddressVerification: async ({ code }) => {
          window.sentCode = code;
          return answered;
        },
      },
    },
    session: null,
    user: null,
    organization: null,
    async load() {
      this.loaded = true;
    },
    addListener(listener) {
      listener(this);
      return () => {};
    },
    async setActive() {},
  };
}

const CLERK_SCRIPT = /clerk-js|clerk\.browser/;

/** `ready`: 'at once' (before React), 'late', or 'never'. */
export async function standInForClerk(page, ready = 'at once') {
  if (ready === 'at once') await page.addInitScript(standIn);
  await page.route(CLERK_SCRIPT, async route => {
    if (ready === 'never') return route.abort();
    if (ready === 'late') await new Promise(resolve => setTimeout(resolve, 1500));
    // The script tag is crossorigin.
    return route.fulfill({
      contentType: 'text/javascript',
      headers: { 'access-control-allow-origin': '*' },
      body: `(${standIn})()`,
    });
  });
}
