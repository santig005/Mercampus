import { logger } from '@/lib/logger';
/* eslint-disable @next/next/no-img-element */
import React from 'react';
import {
  TbChevronLeft,
  TbBrandWhatsapp,
  TbBrandInstagram,
  TbShare2,
} from 'react-icons/tb';
import Carousel from '@/components/Carousel';
import TableSchema from '@/components/seller/index/table/TableSchema';
import { useEffect, useRef, useState } from 'react';
import AvailabilityBadge from '@/components/availability/AvailabilityBadge';
import { sendGAEvent } from '@next/third-parties/google';
import ShareButton from '@/components/products/share/ShareButton';
import SellerProductsBySection from '@/components/seller/SellerProductsBySection';
import { parseIfJSON } from '@/utils/utilFn';
import { useTranslations } from 'next-intl';

// T-167: rendered once, by the modal stack (components/modals/ModalStack.jsx),
// which opens it from the URL (?vendedor=) and closes it by going back in
// history. It used to be rendered by a SellerModalHandler in the seller list,
// nested inside every ProductModal and inside the product and seller pages,
// each copy opened by the same element id.
export default function SellerModal({ seller, open, onClose }) {
  const dialogRef = useRef(null);
  // Its own namespace, not SellerPage's, even though most of the copy
  // matches: the two are separate files (T-81's one-namespace-per-component
  // convention). Merging them into one component is a separate refactor.
  const t = useTranslations('SellerModal');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const [schedules, setSchedules] = useState([]); // State holding the schedules
  const [images, setImages] = useState([]); // State holding the images
  useEffect(() => {
    // Fetch the seller's schedules from the API
    async function fetchSchedules() {
      try {
        setSchedules(seller.schedules);
      } catch (error) {
        logger.error('Error fetching schedules:', error);
      }
    }
    if (seller) {
      fetchSchedules();
      setImages([seller.logo]);
      sendGAEvent('event', 'click_profile', {
        action: 'Clicked Profile',
        seller_name: seller.businessName,
        seller_id: seller._id,
      });
    }
  }, [seller]);

  // T-167d: this component's own share sheet, not the first one in the page.
  const shareRef = useRef(null);
  const handleShowModal = () => shareRef.current?.open();

  return (
    <>
      <dialog
        ref={dialogRef}
        id='seller_modal_stack'
        // invisible: see CarouselModal.
        className='modal modal-top invisible open:[transition-property:opacity,transform] h-dvh backdrop-blur-md'
        // Escape: the URL has to change too, so the stack closes it.
        onCancel={event => {
          event.preventDefault();
          onClose();
        }}
      >
        <ShareButton ref={shareRef} data={seller} type='seller' />
        {seller && (
          <>
            {/* T-73: dark:bg-base-100 - ver la nota en Layout.jsx sobre
                bg-primary (rinde blanco fijo via override en main.css). */}
            <div className='modal-box w-full h-full rounded-none bg-primary dark:bg-base-100 p-0 relative modal-width'>
              <div className='sticky top-0 left-0'>
                <div className='absolute w-full z-10'>
                  <div className='modal-action m-0 justify-between p-2'>
                    <button
                      className='btn btn-circle'
                      aria-label={t('close')}
                      onClick={onClose}
                    >
                      <TbChevronLeft className='icon' />
                    </button>
                  </div>
                </div>
                <Carousel key={seller._id} images={images} _id={seller._id} />
              </div>

              <div className='relative h-auto w-full bg-inherit'>
                <div className='bg-primary dark:bg-base-100 rounded-t-3xl w-full absolute -top-8 flex flex-col gap-2 pt-6'>
                  <div className='flex flex-col pb-48 gap-2'>
                    <div className='px-6 pt-2 mb-1'>
                      <div className='flex flex-col gap-1'>
                        <h2 className='card-title '>{seller.businessName}</h2>{' '}
                        {/* <span className='text-4xl mx-2'>•</span> */}
                        <AvailabilityBadge status={seller.availabilityStatus} />
                      </div>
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
                    <p className='text-[16px] text-base-content px-6 text-balance whitespace-pre-wrap'>
                      {parseIfJSON(seller.description)}
                    </p>
                    <div className='flex flex-col gap-4 mt-4'>
                      <div className=''>
                        <h2 className='card-title px-6 mb-2'>{t('scheduleHeading')}</h2>
                        <TableSchema schedules={schedules} />
                      </div>
                      <div className=''>
                        <h2 className='card-title px-6 mb-2'>
                          {t('productsHeading')}
                        </h2>
                        <div className='px-2'>
                          <SellerProductsBySection sellerId={seller._id} />
                        </div>
                      </div>
                    </div>
                    {/* <div className=''>
                      <h2 className='card-title px-6'>Contacto</h2>
                      <p className='text-[14px] text-secondary px-6'>
                        {seller.phoneNumber}
                      </p>
                      <p className='text-[14px] text-secondary px-6'>
                        {seller.instagramUser}
                      </p>
                    </div> */}
                  </div>
                </div>
              </div>
            </div>
            <div className='fixed bottom-0 h-auto w-full'>
              <div className='bg-base-200 text-base-content rounded-t-3xl p-4 flex flex-col h-auto justify-center modal-width shadow-2xl shadow-black drop-shadow-2xl'>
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
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
      </dialog>
    </>
  );
}
