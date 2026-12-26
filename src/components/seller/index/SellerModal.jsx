import React, { useEffect, useRef } from 'react';
import { TbBrandWhatsapp } from 'react-icons/tb';
import Carousel from '@/components/Carousel';
import TableSchema from '@/components/seller/index/table/TableSchema';
import AvailabilityBadge from '@/components/availability/AvailabilityBadge';
import WhatsAppContactLink from '@/components/contact/WhatsAppContactLink';
import { sendGAEvent } from '@next/third-parties/google';
import ContactBar, { CONTACT_DIALOG } from '@/components/detail/ContactBar';
import DetailActions from '@/components/detail/DetailActions';
import DetailError from '@/components/detail/DetailError';
import DetailView from '@/components/detail/DetailView';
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

  useEffect(() => {
    if (seller) {
      sendGAEvent('event', 'click_profile', {
        action: 'Clicked Profile',
        seller_name: seller.businessName,
        seller_id: seller._id,
      });
    }
  }, [seller]);

  return (
    <>
      <dialog
        ref={dialogRef}
        id='seller_modal_stack'
        // invisible: see CarouselModal.
        className={`${CONTACT_DIALOG} invisible open:[transition-property:opacity,transform] backdrop-blur-md`}
        // Escape: the URL has to change too, so the stack closes it.
        onCancel={event => {
          // T-215: React brings here the `cancel` of the dialogs inside too
          // (report, share, photo), which close by themselves.
          if (event.target !== event.currentTarget) return;
          event.preventDefault();
          onClose();
        }}
      >
        {seller ? (
          <>
            <DetailView
              backLabel={t('close')}
              onBack={onClose}
              photo={<Carousel key={seller._id} images={[seller.logo]} _id={seller._id} />}
            >
              <div className='flex flex-col gap-1 px-6'>
                <h2 className='card-title break-words'>{seller.businessName}</h2>
                <AvailabilityBadge status={seller.availabilityStatus} />
              </div>
              {seller.slogan && (
                <p className='text-[14px] px-6 italic text-secondary'>
                  &quot;
                  <span className='text-orange-800 dark:text-primary bg-primary/10 p-1 rounded-md mx-1 leading-8'>
                    {seller.slogan}
                  </span>
                  &quot;
                </p>
              )}
              <p className='text-[16px] text-base-content px-6 text-balance whitespace-pre-wrap'>
                {parseIfJSON(seller.description)}
              </p>
              <DetailActions type='seller' item={seller} />
              <div className='flex flex-col gap-4 mt-4'>
                <div>
                  <h2 className='card-title px-6 mb-2'>{t('scheduleHeading')}</h2>
                  <TableSchema schedules={seller.schedules} />
                </div>
                <div>
                  <h2 className='card-title px-6 mb-2'>{t('productsHeading')}</h2>
                  <div className='px-2'>
                    <SellerProductsBySection sellerId={seller._id} />
                  </div>
                </div>
              </div>
            </DetailView>
            <ContactBar>
              <WhatsAppContactLink
                place='seller_modal'
                seller={seller}
                message={t('whatsappMessage', { seller: seller.businessName ?? '' })}
                className='btn btn-primary flex-1 flex-nowrap'
                referrerPolicy='no-referrer'
              >
                <TbBrandWhatsapp className='size-6 shrink-0' /> {t('whatsapp')}
              </WhatsAppContactLink>
            </ContactBar>
          </>
        ) : (
          open && <DetailError message={t('errorMessage')} backLabel={t('close')} onBack={onClose} />
        )}
      </dialog>
    </>
  );
}
