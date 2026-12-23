// T-219: a visitor with no saved university is asked for it at the top of every
// list. Both Playwright suites start as somebody who already answered; a test
// about the first visit opts out with `test.use({ storageState: NEW_VISITOR })`.
export const RETURNING_VISITOR = {
  cookies: [
    {
      name: 'selectedUniversity',
      value: encodeURIComponent('Universidad EAFIT'),
      domain: 'localhost',
      path: '/',
      expires: -1,
      httpOnly: false,
      secure: false,
      sameSite: 'Lax',
    },
  ],
  origins: [],
};

export const NEW_VISITOR = { cookies: [], origins: [] };
