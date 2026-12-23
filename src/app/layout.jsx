import localFont from 'next/font/local';
import { SellerProvider } from '@/context/SellerContext';
import { UniversityProvider } from '@/context/UniversityContext';
import { ClerkLoaded, ClerkLoading, ClerkProvider } from '@clerk/nextjs';
import { esMX, enUS } from '@clerk/localizations';
import { NextIntlClientProvider } from 'next-intl';
import { getLocale, getMessages } from 'next-intl/server';
import Analytics from '@/utils/analytics';
import { getSellerContextData } from '@/utils/lib/auth';

import React from 'react';
import '../../public/css/main.css';
import AnimationProvider from '@/components/AnimationProvider';
import { SITE_ICONS, SITE_OG_IMAGE, SITE_URL, titleMetadata } from '@/lib/metadata';
import { APP_HOME } from '@/lib/app-home';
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
  // the routes it currently covers, see src/middleware.js) or the
  // NEXT_LOCALE cookie; falls back to 'es' everywhere else, so unmigrated
  // pages keep rendering exactly as before.
  const locale = await getLocale();
  const messages = await getMessages();
  const clerkLocalization = locale === 'en' ? enUS : esMX;
  const { user: initialUser, seller: initialSeller } =
    await getSellerContextData();

  return (
    <ClerkProvider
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
          {/* T-152c: the Organization JSON-LD lives here, in the server-
              rendered <head>, not in the landing's layout where it first
              went. Everything under <ClerkLoaded> below is absent from the
              HTML the server sends - it only appears once Clerk's script has
              loaded in a browser - so a crawler got the markup only as a
              string inside React's payload, never as an element:
              validator.schema.org (no JavaScript) errored and Google's Rich
              Results Test detected nothing. In the <head> it ships on every
              page, which Google accepts for Organization. */}
          <script
            type='application/ld+json'
            dangerouslySetInnerHTML={{ __html: serializeJsonLd(buildOrganizationJsonLd()) }}
          />
        </head>
        {/* T-179: bg-primary is a fixed near-white (public/css/main.css), so
            the page canvas and the loading screen need their own dark stop,
            or every dark visit opens with a white flash. */}
        <body className='bg-primary dark:bg-base-200'>
          <NextIntlClientProvider locale={locale} messages={messages}>
            <UniversityProvider>
            <SellerProvider initialUser={initialUser} initialSeller={initialSeller}>
              <AnimationProvider>
                <ClerkLoading>
                  <div className='fixed top-0 left-0 z-50 w-full h-full bg-primary dark:bg-base-200 flex items-center justify-center'>
                    <div className='flex justify-center'>
                      <span className='loading loading-infinity loading-lg bg-primary-orange'></span>
                    </div>
                  </div>
                </ClerkLoading>
                <ClerkLoaded>{children}</ClerkLoaded>
              </AnimationProvider>
            </SellerProvider>
            </UniversityProvider>
          </NextIntlClientProvider>
        </body>
        <Analytics />
      </html>
    </ClerkProvider>
  );
}
