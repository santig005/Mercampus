'use client';

import { TbUserFilled } from 'react-icons/tb';
import Hambtn from './Hambtn';
import { UserButton, useAuth } from '@clerk/nextjs';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useSignInHref } from '@/components/auth/useSignInHref';
import UniversitySelector from '@/components/university/UniversitySelector';
export default function Navbar() {
  // T-163: useAuth, not useSession. The server hands it the session, so it is
  // right from the first render; useSession only knows once Clerk's script has
  // loaded, and a signed-in visitor would see the sign-in button until then.
  const { userId } = useAuth();
  const t = useTranslations('Navbar');
  const loginHref = useSignInHref();
  return (
    <>
      {/* <button className='btn-icon'>
        <TbMenu2 className='icon' />
      </button> */}
      
      <Hambtn />
      {userId ? (
        <>
          <UniversitySelector />
          {/* The circle holds the avatar's place until Clerk draws it. */}
          <div className='size-12 rounded-full bg-base-300'>
            <UserButton
              appearance={{
                elements: {
                  userButtonAvatarBox: {
                    width: '48px',
                    height: '48px',
                  },
                },
              }}
            />
          </div>
        </>
      ) : (
        <>
        <UniversitySelector />
        <Link
          href={loginHref}
          aria-label={t('signInAria')}
          className='btn-icon !bg-slate-700'
        >
          <p className=''>
            <TbUserFilled className='icon text-primary' />
          </p>
        </Link>
        </>
      )}
      
    </>
  );
}
