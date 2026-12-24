import { AuthenticateWithRedirectCallback } from '@clerk/nextjs';
import { oauthCallbackProps } from '@/lib/auth-forms';
import { privatePageTitle } from '@/lib/page-metadata';

export const generateMetadata = privatePageTitle('callback');

// Where Google sends people back. Clerk goes straight to the destination when
// the account already existed; a new one, or a cancelled attempt, stops here.
export default async function SSOCallback({ searchParams }) {
  const { redirect_url: destination } = await searchParams;
  return (
    <main className='flex h-dvh items-center justify-center'>
      <span className='loading loading-infinity loading-lg bg-primary-orange' />
      <AuthenticateWithRedirectCallback {...oauthCallbackProps(destination)} />
    </main>
  );
}
