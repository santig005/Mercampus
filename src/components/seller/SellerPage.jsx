'use client';
import { logger } from '@/lib/logger';

import { useEffect, useRef, useState } from 'react';
import {
  TbChevronLeft,
  TbBrandWhatsapp,
  TbBrandInstagram,
  TbFlag,
  TbShare2,
} from 'react-icons/tb';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import Carousel from '@/components/Carousel';
import TableSchema from '@/components/seller/index/table/TableSchema';
import AvailabilityBadge from '@/components/availability/AvailabilityBadge';
import SellerProductsBySection from '@/components/seller/SellerProductsBySection';
import { sendGAEvent } from '@next/third-parties/google';
import ShareButton from '../products/share/ShareButton';
import ReportDialog from '@/components/reports/ReportDialog';
import { parseIfJSON } from '@/utils/utilFn';
import { localizedHref } from '@/i18n/routing';

export default function SellerPage({ id }) {
  const [seller, setSeller] = useState(null);
  const [schedules, setSchedules] = useState([]);
  const [images, setImages] = useState([]);
  const [loading, setLoading] = useState(false);

  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations('SellerPage');

  useEffect(() => {
    if (!id) return;

    async function fetchSeller() {
      setLoading(true);
      try {
        const response = await fetch(`/api/sellers/${id}`);
        const data = await response.json();

        if (data.error) {
          logger.error('Error fetching seller:', data.error);
          return;
        }

        setSeller(data.seller);
        setSchedules(data.seller.schedules);
        setImages([data.seller.logo]);
      } catch (error) {
        logger.error('Error fetching seller:', error);
      }
      setLoading(false);
    }
    fetchSeller();
  }, [id]);

  // T-167d: this component's own share sheet, not the first one in the page.
  const shareRef = useRef(null);
  const handleShowModal = () => shareRef.current?.open();

  // T-149: this component's own report dialog.
  const reportRef = useRef(null);
  const handleShowReport = () => reportRef.current?.open();

  if (!seller) {
    return (
      <div className='fixed inset-0 flex items-center justify-center z-50'>
        <div className='flex justify-center'>
          <span className='loading loading-infinity loading-lg bg-primary-orange'></span>
        </div>
      </div>
    );
  }

  return (
    <div>
      {loading ? (
        <div className='fixed inset-0 flex items-center justify-center z-50'>
          <div className='flex justify-center'>
            <span className='loading loading-infinity loading-lg bg-primary-orange'></span>
          </div>
        </div>
      ) : (
        <dialog id='seller_page' className='modal modal-top modal-open h-dvh'>
          {/* T-167c: this page is laid out as an always-open dialog. Its id was
              `seller_modal`, the same as the SellerModal nested inside it -
              which was never opened (its state had no setter call) and is
              gone - and as every other SellerModal on the site. */}
          <ShareButton ref={shareRef} data={seller} type='seller' />
          <ReportDialog ref={reportRef} targetType='seller' targetId={id} />
          {seller ? (
            <>
              {/* T-73: dark:bg-base-100 - ver la nota en Layout.jsx sobre
                  bg-primary (rinde blanco fijo via override en main.css). */}
              <div className='modal-box w-full h-full rounded-none bg-primary dark:bg-base-100 p-0 relative'>
                <div className='sticky top-0 left-0'>
                  <div className='absolute w-full z-10'>
                    <div className='modal-action m-0 justify-between p-2'>
                      <button
                        className='btn btn-circle'
                        aria-label={t('back')}
                        onClick={() => {
                          // T-81: bare push('/antojos') would land on the
                          // Spanish URL while the root layout - frozen
                          // across client-side navigation - keeps
                          // rendering English (see src/i18n/routing.ts).
                          router.push(localizedHref('/antojos', locale));
                        }}
                      >
                        <TbChevronLeft className='icon' />
                      </button>
                    </div>
                  </div>
                  {seller && seller.logo && (
                    <Carousel
                      key={seller._id}
                      images={images}
                      _id={seller._id}
                    />
                  )}
                </div>

                <div className='relative h-auto bg-inherit'>
                  <div className='bg-primary dark:bg-base-100 rounded-t-3xl w-full absolute -top-8 flex flex-col gap-2 pt-6'>
                    <div className='flex flex-col pb-48 gap-2'>
                      <div className='flex flex-col px-6 gap-1'>
                        <h2 className='text-lg font-semibold break-words'>
                          {seller.businessName}
                        </h2>
                        <AvailabilityBadge availability={seller.availability} />
                      </div>
                      {seller.slogan && (
                        <p className='text-[14px] px-6 italic text-secondary'>
                          &quot;
                          <span className='text-primary bg-primary/10 p-1 rounded-md mx-1 leading-8'>
                            {seller.slogan}
                          </span>
                          &quot;
                        </p>
                      )}
                      <p className='text-[14px] text-secondary px-6 text-balance whitespace-pre-wrap'>
                        {parseIfJSON(seller.description)}
                      </p>
                      <div className=''>
                        <h2 className='card-title px-6'>{t('scheduleHeading')}</h2>
                        {schedules && <TableSchema schedules={schedules} />}
                      </div>
                      <h2 className='card-title px-6 mb-2'>
                        {t('productsHeading')}
                      </h2>
                      <div className='px-2'>
                        <SellerProductsBySection sellerId={seller._id} />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              <div className='fixed bottom-0 h-auto w-full'>
                <div className='bg-base-200 rounded-t-3xl p-4 flex flex-col h-auto justify-center modal-width shadow-2xl shadow-black drop-shadow-2xl'>
                  <div className='flex justify-center items-center h-full'>
                    <div className='flex flex-col justify-between w-full'>
                      <div className='join w-full'>
                        {seller.instagramUser && (
                          <a
                            href={`https://www.instagram.com/_u/${seller.instagramUser}`}
                            className='btn btn-primary border-none join-item w-1/2'
                            target='_blank'
                            referrerPolicy='no-referrer'
                            onClick={() => {
                              sendGAEvent('event', 'click_instagram', {
                                action: 'Clicked Instagram Link',
                                seller_name: seller.businessName,
                                seller_instagramUser: seller.instagramUser,
                                seller_id: seller._id,
                              });
                            }}
                          >
                            <TbBrandInstagram className='icon' /> {t('instagram')}
                          </a>
                        )}
                        <a
                          href={`https://wa.me/+57${seller.phoneNumber}?text=${encodeURIComponent(
                            t('whatsappMessage', { seller: seller.businessName ?? '' })
                          )}`}
                          className={`btn btn-primary join-item ${
                            seller.instagramUser ? 'w-1/2' : 'w-full'
                          }`}
                          target='_blank'
                          referrerPolicy='no-referrer'
                          onClick={() => {
                            sendGAEvent('event', 'click_whatsapp_seller', {
                              action: 'Clicked WhatsApp Link',
                              seller_name: seller.businessName,
                              seller_id: seller._id,
                            });
                          }}
                        >
                          <TbBrandWhatsapp className='icon' /> {t('whatsapp')}
                        </a>
                      </div>
                      <button
                        className='btn btn-secondary w-full mt-2'
                        onClick={handleShowModal}
                      >
                        {t('recommend')} <TbShare2 className='icon' />
                      </button>
                      <button
                        className='btn btn-ghost w-full mt-2'
                        onClick={handleShowReport}
                      >
                        {t('report')} <TbFlag className='icon' />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </>
          ) : (
            <div className=''></div>
          )}
        </dialog>
      )}
    </div>
  );
}
