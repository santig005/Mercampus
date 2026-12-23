/* eslint-disable @next/next/no-img-element */
'use client';
import Carousel from '@/components/Carousel';
import { parseIfJSON, priceFormat } from '@/utils/utilFn';
import React, { memo, useEffect, useRef } from 'react';
import { TbBrandWhatsapp, TbChevronLeft, TbHeart } from 'react-icons/tb';
import TableSchema from '@/components/seller/index/table/TableSchema';
import ContactBar, { CONTACT_DIALOG } from '@/components/detail/ContactBar';
import DetailActions from '@/components/detail/DetailActions';
import DetailView from '@/components/detail/DetailView';
import AvailabilityBadge from '@/components/availability/AvailabilityBadge';
import WhatsAppContactLink from '@/components/contact/WhatsAppContactLink';
import { sendGAEvent } from '@next/third-parties/google';
import { useTranslations } from 'next-intl';

// T-167: rendered once, by the modal stack (components/modals/ModalStack.jsx),
// which opens it from the URL (?producto=) and closes it by going back in
// history. It used to be rendered by a ProductModalHandler in every list and
// opened by element id, and it carried its own nested SellerModal - so every
// product -> seller -> product hop mounted another pair of dialogs. Now the
// seller is opened through the stack too (`onOpenSeller`), as its own entry.
function ProductModal({ product, theKey, open, onClose, onOpenSeller }) {
  const dialogRef = useRef(null);
  // Its own namespace, not ProductPage's, even where the copy matches: the
  // two stopped being twins in T-167 (this one has the error state and the
  // favourites placeholder), same convention T-81 used for AddProductPage /
  // EditProductForm.
  const t = useTranslations('ProductModal');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const name = product?.name || '';
  const seller = product?.sellerId || {};
  const schedules = product?.schedules || [];
  const images = product?.images || [];

  useEffect(() => {
    if (product) {
      sendGAEvent('event', 'product_click', {
        action: 'Clicked Product',
        product_name: product.name,
        product_price: product.price,
        seller_name: product.sellerId?.businessName || '',
        product_id: product._id,
      });
    }
  }, [product]);

  return (
    <div>
      <dialog
        ref={dialogRef}
        id={`product_modal_${theKey}`}
        // invisible: see CarouselModal.
        className={`${CONTACT_DIALOG} invisible open:[transition-property:opacity,transform] backdrop-blur-md`}
        // Escape: the URL has to change too, so the stack closes it
        // (history.back) instead of the browser closing only the dialog.
        onCancel={event => {
          // T-215: React brings here the `cancel` of the dialogs inside too
          // (report, share, photo), which close by themselves.
          if (event.target !== event.currentTarget) return;
          event.preventDefault();
          onClose();
        }}
      >
        {product ? (
          <>
            <DetailView
              backLabel={t('close')}
              onBack={onClose}
              photo={<Carousel key={product._id} images={images} _id={product._id} name={name} />}
            >
              <div className='flex flex-col px-6 gap-1'>
                <h2 className='text-lg font-semibold break-words dark:text-base-content'>{name}</h2>
                <AvailabilityBadge
                  availability={product.availability}
                  status={product.availabilityStatus}
                />
              </div>
              <p className='text-[14px] text-secondary px-6 text-balance whitespace-pre-wrap'>
                {parseIfJSON(product.description || '')}
              </p>
              <button
                type='button'
                className='btn mx-6 max-w-[calc(100%-3rem)] flex-nowrap self-start'
                // The seller with the schedules this product already
                // carries: SellerModal's shape, no request needed.
                onClick={() => onOpenSeller({ ...seller, schedules })}
              >
                <div className='rounded-full size-10 shrink-0 overflow-hidden'>
                  <img className='img-full' src={seller.logo} alt={t('sellerLogoAlt')} />
                </div>
                <p className='my-card-subtitle !text-[14px] truncate'>{seller.businessName}</p>
              </button>
              <DetailActions type='product' item={product} />
              <div className='mt-2'>
                <h2 className='card-title px-6 dark:text-base-content'>{t('scheduleHeading')}</h2>
                <TableSchema schedules={schedules} />
              </div>
            </DetailView>
            <ContactBar>
              <p className='text-lg font-bold whitespace-nowrap'>{priceFormat(product.price || 0)}</p>
              <WhatsAppContactLink
                place='product_modal'
                seller={seller}
                product={{ _id: product._id, name }}
                message={t('whatsappMessage', {
                  seller: seller?.businessName || t('defaultSellerGreeting'),
                  product: name,
                })}
                className='btn btn-primary ml-auto flex-1 flex-nowrap px-3 sm:max-w-sm'
                aria-label={t('contactWhatsappAria', {
                  seller: seller?.businessName || t('defaultSeller'),
                })}
              >
                <TbBrandWhatsapp className='size-6 shrink-0' /> {t('contactWhatsapp')}
              </WhatsAppContactLink>
            </ContactBar>
          </>
        ) : (
          <div className='relative'>
            <div className='absolute w-full z-10'>
              <div className='modal-action m-0 justify-between p-2'>
                <button className='btn btn-circle' aria-label={t('close')} onClick={onClose}>
                  <TbChevronLeft className='icon' />
                </button>
                {/* T-93: named, not wired. This heart has no onClick and never
                    had one - favourites are T-68, blocked on a product
                    decision. A screen reader could already reach it and heard
                    "button"; now it hears what it is. */}
                <button className='btn btn-circle' aria-label={t('favoriteAria')}>
                  <TbHeart className='icon' />
                </button>
              </div>
            </div>
            <h2 className='font-medium text-pretty'>
              {t('errorMessage')}
            </h2>
          </div>
        )}
      </dialog>
    </div>
  );
}

export default memo(ProductModal);
