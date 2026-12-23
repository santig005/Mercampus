'use client';
import React from 'react';
import { SignOutButton, useUser } from '@clerk/nextjs';
import { useSignInHref, useSignUpHref } from '@/components/auth/useSignInHref';
import SidebarBtn from '@/components/header/SidebarBtn';
import ThemeToggle from '@/components/header/ThemeToggle';
import { useSeller } from '@/context/SellerContext';
import { useTranslations } from 'next-intl';

import {
  MdFastfood,
  MdOutlineFastfood,
  MdShoppingBag,
  MdOutlineShoppingBag,
  MdLiveHelp,
  MdOutlineLiveHelp,
  MdEmojiPeople,
  MdInfo,
  MdOutlineInfo,
  MdAdminPanelSettings,
  MdOutlineAdminPanelSettings,
  MdReport,
  MdOutlineReport
} from 'react-icons/md';

import {
  BsBagCheck,
  BsBagCheckFill,
  BsBagPlus,
  BsBagPlusFill,
  BsBarChart,
  BsBarChartFill,
  BsBuildingFillGear,
  BsCalendarCheck,
  BsCalendarCheckFill,
  BsPeople,
  BsPeopleFill,
  BsPersonAdd,
  BsPersonFillAdd,
  BsPersonFillGear,
  BsPersonGear,
} from 'react-icons/bs';

import {
  FaPersonWalkingArrowLoopLeft,
  FaPersonWalkingDashedLineArrowRight,
  FaPersonWalkingLuggage,
} from 'react-icons/fa6';

// T-172: `topClassName` lets a caller that stacks something above the
// h-16 navbar row (see the two [locale] layouts) push this list down to
// clear it. Defaults to the plain navbar's own height - every unmigrated
// layout (src/app/antojos/layout.jsx, src/app/marketplace/layout.jsx) still
// renders the navbar flush at the top, so they get the original spacing
// unchanged.
const SideBar = ({ userId, topClassName = 'pt-16' }) => {
  const { seller } = useSeller();
  const { user } = useUser();
  // Rendered by both the [locale] layouts and the unmigrated
  // src/app/antojos|marketplace layouts; the root NextIntlClientProvider
  // covers all four, so the unmigrated ones resolve to the default (Spanish).
  const t = useTranslations('SideBar');
  const loginHref = useSignInHref();
  const registerHref = useSignUpHref();

  // T-104: read from Clerk's publicMetadata, not from Mongo's `role` - T-12
  // retired that field as the source of truth for admin. Clerk exposes
  // publicMetadata on the client in the user resource the session already
  // loaded, so this costs no extra request.
  //
  // Showing a nav item is cosmetic: the real gate is proxy.js, which
  // checks the same publicMetadata server-side before /admin/* renders at
  // all. Hiding the link is a convenience, never the authorisation.
  const isAdmin = user?.publicMetadata?.role === 'admin';

  return (
    // Closed, it is off-screen but its links would still take Tab stops. Hidden
    // after the slide out (300ms), shown at once so it can receive focus.
    <div
      id='sidebar-menu'
      className='drawer-side invisible transition-[visibility] duration-300 [.drawer-toggle:checked~&]:duration-0'
    >
      <label
        htmlFor='my-dibujador'
        aria-label={t('closeSidebar')}
        className='drawer-overlay'
      ></label>
      {/* T-73: dark:bg-base-200 - ver la nota sobre bg-primary en Layout.jsx,
          es el mismo caso (bg-primary rinde un blanco fijo por el override
          de main.css, no el naranja de marca). */}
      <ul tabIndex={-1} className={`menu text-base-content min-h-full w-72 p-4 ${topClassName} bg-primary dark:bg-base-200 flex flex-col justify-between`}>
        <div className='mt-4 flex flex-col gap-2'>
          <li>
            <SidebarBtn
              text={t('antojos')}
              goto='/antojos'
              iconActive={<MdFastfood className='size-5' />}
              iconInactive={<MdOutlineFastfood className='size-5' />}
            />
          </li>
          <li>
            <SidebarBtn
              text={t('marketplace')}
              goto='/marketplace'
              iconActive={<MdShoppingBag className='size-5' />}
              iconInactive={<MdOutlineShoppingBag className='size-5' />}
            />
          </li>
          <li className='menu p-0'>
            <details open>
              <summary className='hover:cursor-pointer p-2 pe-4 mb-2'>
                <MdEmojiPeople className='size-5' />
                {t('sellers')}
              </summary>
              <ul className='flex flex-col gap-2'>
                <li>
                  <SidebarBtn
                    text={t('sellerList')}
                    goto='/antojos/sellers/list'
                    iconActive={<BsPeopleFill className='size-5' />}
                    iconInactive={<BsPeople className='size-5' />}
                  />
                </li>
                {
                  <>
                    {(seller === "None" || seller === false) && (
                      <li>
                        <SidebarBtn
                          text={t('becomeSeller')}
                          goto='/antojos/sellers/register'
                          iconActive={<BsPersonFillAdd className='size-5' />}
                          iconInactive={<BsPersonAdd className='size-5' />}
                        />
                      </li>
                    )}
                    {seller !== "None" && seller && !seller?.approved && (
                      <li>
                        <SidebarBtn
                          text={t('applicationPending')}
                          goto='/antojos/sellers/approving'
                          iconActive={<BsPersonFillAdd className='size-5' />}
                          iconInactive={<BsPersonAdd className='size-5' />}
                        />
                      </li>
                    )}
                  </>
                }
              </ul>
            </details>
          </li>
          {userId && seller?.approved && (
            <li className='menu p-0'>
              <details open>
                <summary className='hover:cursor-pointer p-2 pe-4 mb-2'>
                  <BsBuildingFillGear className='size-5' />
                  {t('manage')}
                </summary>
                <ul className='flex flex-col gap-2'>
                  <li>
                    <SidebarBtn
                      text={t('contactsPanel')}
                      goto='/antojos/sellers/panel'
                      iconActive={<BsBarChartFill className='size-5' />}
                      iconInactive={<BsBarChart className='size-5' />}
                    />
                  </li>
                  <li>
                    <SidebarBtn
                      text={t('addProducts')}
                      goto='/antojos/product/add'
                      iconActive={<BsBagPlusFill className='size-5' />}
                      iconInactive={<BsBagPlus className='size-5' />}
                    />
                  </li>
                  <li>
                    <SidebarBtn
                      text={t('editProducts')}
                      goto='/antojos/sellers/products/edit'
                      iconActive={<BsBagCheckFill className='size-5' />}
                      iconInactive={<BsBagCheck className='size-5' />}
                    />
                  </li>
                  <li>
                    <SidebarBtn
                      text={t('editProfile')}
                      goto='/antojos/sellers/profile/edit'
                      iconActive={<BsPersonFillGear className='size-5' />}
                      iconInactive={<BsPersonGear className='size-5' />}
                    />
                  </li>
                  <li>
                    <SidebarBtn
                      text={t('schedules')}
                      goto='/antojos/sellers/schedules'
                      iconActive={<BsCalendarCheckFill className='size-5' />}
                      iconInactive={<BsCalendarCheck className='size-5' />}
                    />
                  </li>
                </ul>
              </details>
            </li>
          )}
          {isAdmin && (
            <li className='menu p-0'>
              <details open>
                <summary className='hover:cursor-pointer p-2 pe-4 mb-2'>
                  <MdAdminPanelSettings className='size-5' />
                  {t('admin')}
                </summary>
                <ul className='flex flex-col gap-2'>
                  <li>
                    <SidebarBtn
                      text={t('manageSellers')}
                      goto='/admin/sellers'
                      iconActive={<MdAdminPanelSettings className='size-5' />}
                      iconInactive={<MdOutlineAdminPanelSettings className='size-5' />}
                    />
                  </li>
                  <li>
                    <SidebarBtn
                      text={t('manageReports')}
                      goto='/admin/reports'
                      iconActive={<MdReport className='size-5' />}
                      iconInactive={<MdOutlineReport className='size-5' />}
                    />
                  </li>
                </ul>
              </details>
            </li>
          )}
          <li>
            <SidebarBtn
              text={t('help')}
              goto='/antojos/pqrs'
              iconActive={<MdLiveHelp className='size-5' />}
              iconInactive={<MdOutlineLiveHelp className='size-5' />}
            />
          </li>
          <li>
            <SidebarBtn
              text={t('about')}
              goto='/'
              iconActive={<MdInfo className='size-5' />}
              iconInactive={<MdOutlineInfo className='size-5' />}
            />
          </li>
          <li>
            <ThemeToggle />
          </li>
        </div>
        <div className='mb-4'>
          {!userId ? (
            <li className='flex flex-col gap-2'>
              <SidebarBtn
                text={t('signIn')}
                goto={loginHref}
                iconInactive={
                  <FaPersonWalkingDashedLineArrowRight className='size-5' />
                }
              />
              <SidebarBtn
                text={t('signUp')}
                goto={registerHref}
                iconInactive={<FaPersonWalkingLuggage className='size-5' />}
              />
            </li>
          ) : (
            <li>
              <SignOutButton className='btn'>
                <p>
                  <FaPersonWalkingArrowLoopLeft className='size-5' />
                  {t('signOut')}
                </p>
              </SignOutButton>
            </li>
          )}
        </div>
      </ul>
    </div>
  );
};

export default SideBar;
