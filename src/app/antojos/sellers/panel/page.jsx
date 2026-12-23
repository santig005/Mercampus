import { redirect } from 'next/navigation';

import SellerPanel from '@/components/seller/SellerPanel';
import { signInHref } from '@/lib/auth-forms';
import { getSellerPanelStats } from '@/server/orders/getSellerPanelStats';
import { privatePageTitle } from '@/lib/page-metadata';

// T-44, T-144. Server Component: reads the store's contacts and orders straight
// from Mongo (src/server/orders/getSellerPanelStats) and writes nothing. The
// redirects mirror useCheckSeller('sellerApproved', '/antojos/sellers/approving')
// (SellerContext.js) - the same targets every other approved-seller-only
// screen uses - so this page doesn't need a Client Component just to run that
// check.
export const generateMetadata = privatePageTitle('contacts');

export default async function SellerPanelPage() {
  const access = await getSellerPanelStats();

  if (access.status === 'no-session') {
    redirect(signInHref('/antojos/sellers/panel'));
  }
  if (access.status === 'no-seller') {
    redirect('/antojos/sellers/register');
  }
  if (access.status === 'not-approved') {
    redirect('/antojos/sellers/approving');
  }

  return (
    <SellerPanel
      sellerId={access.sellerId}
      contacts={access.contacts}
      orders={access.orders}
    />
  );
}
