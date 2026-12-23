import Layout from '@/components/layout/Layout';
import React from 'react';
import { auth } from '@clerk/nextjs/server';
import SideBar from '@/components/seller/SideBar';
import { setRequestLocale } from 'next-intl/server';
import LocaleSwitcher from '@/components/general/LocaleSwitcher';
import { ModalStackProvider } from '@/components/modals/ModalStack';

// T-81: duplicated from src/app/marketplace/layout.jsx on purpose, not
// shared - see the matching note in src/app/[locale]/antojos/layout.jsx.
// That tree still owns /marketplace/[id], the only unmigrated marketplace
// sub-route, and its layout keeps wrapping it exactly as before.
//
// LocaleSwitcher renders here, outside <Layout>, instead of going into
// Layout/Navbar - those are shared with the non-migrated
// src/app/marketplace/layout.jsx, so putting it there would leak the
// switcher into a tree this task must not touch (see the matching note in
// the antojos layout).
//
// dark:bg-base-200 on this row: it sits directly on <body>'s bg-primary,
// which public/css/main.css pins to near-white in BOTH themes (see the
// bg-primary note in CLAUDE.md - it caused a real light-on-dark regression
// in T-100). Layout's own header row carries the same override for the
// same reason; without it this strip would render light even in dark mode.
export default async function layout({ children, params }) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { userId } = await auth();
  return (
    <div className='drawer z-40'>
      <input id='my-dibujador' type='checkbox' className='drawer-toggle hidden' />
      <div className='drawer-content'>
        <div className='flex justify-end px-3 pt-2 sm:px-4 dark:bg-base-200'>
          <LocaleSwitcher />
        </div>
        <Layout>
          {/* T-167: one product modal for every list in this layout, kept
              in the URL (?producto=) so the back button closes it. */}
          <ModalStackProvider>{children}</ModalStackProvider>
        </Layout>
      </div>
      {/* T-172: see the identical row and fix in the antojos layout - the
          switcher row above adds 32px on top of Layout's own h-16 navbar,
          which pt-24 (pt-16 + that row's height) accounts for. */}
      <SideBar userId={userId} topClassName='pt-24' />
    </div>
  );
}
