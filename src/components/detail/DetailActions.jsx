'use client';
import { useRef } from 'react';
import { useTranslations } from 'next-intl';
import { sendGAEvent } from '@next/third-parties/google';
import { TbBrandInstagram, TbFlag, TbShare2 } from 'react-icons/tb';
import ShareButton from '@/components/products/share/ShareButton';
import ReportDialog from '@/components/reports/ReportDialog';

/**
 * T-215: what can be done with a product or a store besides writing to the
 * seller. It used to be in the contact bar, which it made 236px tall.
 *
 * `type` is 'product' or 'seller', and `item` that product or store.
 */
export default function DetailActions({ type, item, canReport = false }) {
  const t = useTranslations('DetailActions');
  // T-167d: this item's own dialogs, not the first ones in the page.
  const shareRef = useRef(null);
  const reportRef = useRef(null);

  // Safari does not focus a button that is clicked, and the dialog gives the
  // focus back to whatever had it.
  const openShare = event => {
    event.currentTarget.focus({ preventScroll: true });
    shareRef.current?.open();
  };
  const openReport = event => {
    event.currentTarget.focus({ preventScroll: true });
    reportRef.current?.open();
  };

  return (
    <div className='flex flex-wrap gap-2 px-6'>
      {type === 'seller' && item.instagramUser && (
        <a
          href={`https://www.instagram.com/_u/${item.instagramUser}`}
          className='btn btn-secondary flex-nowrap px-3'
          target='_blank'
          referrerPolicy='no-referrer'
          onClick={() => {
            sendGAEvent('event', 'click_instagram', {
              action: 'Clicked Instagram Link',
              seller_name: item.businessName,
              seller_instagramUser: item.instagramUser,
              seller_id: item._id,
            });
          }}
        >
          <TbBrandInstagram className='size-5' /> {t('instagram')}
        </a>
      )}
      <button type='button' className='btn btn-secondary flex-nowrap px-3' onClick={openShare}>
        <TbShare2 className='size-5' /> {t('recommend')}
      </button>
      {canReport && (
        <button type='button' className='btn btn-ghost flex-nowrap px-3' onClick={openReport}>
          <TbFlag className='size-5' /> {t('report')}
        </button>
      )}
      <ShareButton ref={shareRef} data={item} type={type} />
      {canReport && <ReportDialog ref={reportRef} targetType={type} targetId={item._id} />}
    </div>
  );
}
