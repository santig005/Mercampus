import localFont from 'next/font/local';
import { SellerProvider } from '@/context/SellerContext';
import { UniversityProvider } from '@/context/UniversityContext';
import { ClerkProvider } from '@clerk/nextjs';
import { esMX, enUS } from '@clerk/localizations';
import { NextIntlClientProvider } from 'next-intl';
import { getLocale, getMessages } from 'next-intl/server';
import { cookies } from 'next/headers';
import Analytics from '@/utils/analytics';
import { getSellerContextData } from '@/utils/lib/auth';

import React from 'react';
import '../../public/css/main.css';
import AnimationProvider from '@/components/AnimationProvider';
import { SITE_ICONS, SITE_OG_IMAGE, SITE_URL, titleMetadata } from '@/lib/metadata';
import { APP_HOME } from '@/lib/app-home';
import { knownUniversity, markSavedUniversityScript, UNIVERSITY_COOKIE } from '@/lib/university';
import { buildOrganizationJsonLd, serializeJsonLd } from '@/lib/structured-data';

// T-171: self-hosted so no build depends on Google Fonts answering. One
// variable file (latin, the same coverage Google served) for weights 400-700;
// licence in src/fonts/OFL.txt. The fallback face is hand-written in
// public/css/main.css: next/font/local would measure this file at its default
// instance (weight 100) and size Arial too narrow.
const montserrat = localFont({
  src: '../fonts/montserrat-latin-wght-normal.woff2',
  weight: '400 700',
  style: 'normal',
  display: 'swap',
  preload: true,
  adjustFontFallback: false,
  fallback: ['Montserrat Fallback'],
});

export const metadata = {
  // T-76: the template lives in src/lib/metadata.ts. It used to be
  // `template: 'Mercampus'` right here - no `%s`, so it interpolated nothing
  // and flattened any page title to the literal site name.
  title: titleMetadata,
  description:
    'Plataforma que conecta estudiantes en la universidad para la compra y venta de alimentos',
  metadataBase: new URL(SITE_URL),
  // T-162: five of the seven files declared here did not exist (404 in
  // production). See SITE_ICONS in src/lib/metadata.ts.
  icons: SITE_ICONS,
  manifest: '/manifest.json',
  openGraph: {
    type: 'website',
    title: 'Mercampus',
    description:
      'Plataforma que conecta estudiantes en la universidad para la compra y venta de alimentos',
    siteName: 'Mercampus',
    url: 'https://mercampus.vercel.app/',
    images: [SITE_OG_IMAGE],
  },
};

export default async function RootLayout({ children }) {
  // Resolved from the locale negotiated by next-intl's middleware (only for
  // the routes it currently covers, see src/proxy.js) or the
  // NEXT_LOCALE cookie; falls back to 'es' everywhere else, so unmigrated
  // pages keep rendering exactly as before.
  const locale = await getLocale();
  const messages = await getMessages();
  const clerkLocalization = locale === 'en' ? enUS : esMX;
  const { user: initialUser, seller: initialSeller } =
    await getSellerContextData();
  const universityCookie = (await cookies()).get(UNIVERSITY_COOKIE)?.value;

  return (
    <ClerkProvider
      // T-178: Clerk 6 stopped handing the session to the server render unless
      // asked. Without this, useAuth() answers "signed out" in every page's
      // HTML and the header flashes a sign-in button (T-163). It costs no
      // static page: getSellerContextData() above already reads the request.
      dynamic
      localization={clerkLocalization}
      // T-152b: Clerk's default is '/', which is about to become the landing
      // page. Signing out keeps landing on the catalogue, as it always has.
      afterSignOutUrl={APP_HOME}
      appearance={{
        // baseTheme: dark,
        variables: { colorPrimary: '#FF7622' },
      }}
    >
      <html lang={locale} className={`${montserrat.className} hide-scrollbar`}>
        <head>
          {/* T-73: runs before React hydrates, so the theme is applied without
              a light->dark flash on load. It cannot live in a component: by
              the time React mounts, the first paint has already happened.
              Order: `?theme=` (a one-load override, not persisted - for
              sharing a link in a given theme, and what
              scripts/lighthouse-dark.mjs uses), then the visitor's saved
              choice, then their OS setting.
              T-179: it always ends up setting data-theme. When it left the
              attribute out, daisyUI followed the OS on its own while every
              `dark:` class did not, and an OS-dark first visit rendered
              half-dark. localStorage gets its own try because reading it can
              throw (blocked storage), and that must not skip the OS check. */}
          <script
            dangerouslySetInnerHTML={{
              __html:
                "(function(){var ok=function(v){return v==='dark'||v==='light'};var t=new URLSearchParams(location.search).get('theme');if(!ok(t)){try{t=localStorage.getItem('theme')}catch(e){}}if(!ok(t)){t=window.matchMedia&&matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}document.documentElement.setAttribute('data-theme',t)})();",
            }}
          />
          {!knownUniversity(universityCookie) && (
            <script dangerouslySetInnerHTML={{ __html: markSavedUniversityScript }} />
          )}
          {/* T-152c: the Organization JSON-LD lives here, in the server-
              rendered <head>, so it ships on every page, which Google
              accepts for Organization. */}
          <script
            type='application/ld+json'
            dangerouslySetInnerHTML={{ __html: serializeJsonLd(buildOrganizationJsonLd()) }}
          />
        </head>
        {/* T-179: bg-primary is a fixed near-white (public/css/main.css), so
            the page canvas needs its own dark stop, or every dark visit
            opens with a white flash. */}
        <body className='bg-primary dark:bg-base-200'>
          <NextIntlClientProvider locale={locale} messages={messages}>
            <UniversityProvider cookieValue={universityCookie}>
            <SellerProvider initialUser={initialUser} initialSeller={initialSeller}>
              {/* T-163: children used to wait inside <ClerkLoaded>, which
                  renders nothing on the server, so every page's HTML was a
                  loading screen and nothing painted until Clerk's script
                  arrived. A component that needs Clerk's client waits for it
                  by itself (`isLoaded`); do not wrap the tree again. */}
              <AnimationProvider>{children}</AnimationProvider>
            </SellerProvider>
            </UniversityProvider>
          </NextIntlClientProvider>
        </body>
        <Analytics />
      </html>
    </ClerkProvider>
  );
}
