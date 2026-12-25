'use client';

import { TbBrandWhatsapp } from 'react-icons/tb';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import Carousel from '@/components/Carousel';
import TableSchema from '@/components/seller/index/table/TableSchema';
import AvailabilityBadge from '@/components/availability/AvailabilityBadge';
import WhatsAppContactLink from '@/components/contact/WhatsAppContactLink';
import SellerProductsBySection from '@/components/seller/SellerProductsBySection';
import ContactBar, { CONTACT_DIALOG } from '@/components/detail/ContactBar';
import DetailActions from '@/components/detail/DetailActions';
import DetailView from '@/components/detail/DetailView';
import { useSuggestedUniversity } from '@/context/UniversityContext';
import { parseIfJSON } from '@/utils/utilFn';
import { localizedHref } from '@/i18n/routing';

// `seller` is GET /api/sellers/[id]'s answer and `products` that seller's list,
// both read on the server (T-31b). `products` is null when that read failed.
export default function SellerPage({ seller, products }) {
  const { schedules } = seller;
  useSuggestedUniversity(seller.university);

  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations('SellerPage');

  return (
    <div>
      <dialog id='seller_page' className={`${CONTACT_DIALOG} modal-open !bg-base-200`}>
        {/* T-167c: this page is laid out as an always-open dialog. Its id was
            `seller_modal`, the same as the SellerModal nested inside it -
            which was never opened (its state had no setter call) and is
            gone - and as every other SellerModal on the site. */}
        <DetailView
          backLabel={t('back')}
          // localizedHref: the English page goes back to the English list (T-81).
          onBack={() => router.push(localizedHref('/antojos', locale))}
          photo={
            seller.logo && <Carousel key={seller._id} images={[seller.logo]} _id={seller._id} />
          }
        >
          <div className='flex flex-col px-6 gap-1'>
            <h1 className='text-lg font-semibold break-words'>{seller.businessName}</h1>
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
          <p className='text-[14px] text-secondary px-6 text-balance whitespace-pre-wrap'>
            {parseIfJSON(seller.description)}
          </p>
          <DetailActions type='seller' item={seller} />
          <div className='mt-2'>
            <h2 className='card-title px-6'>{t('scheduleHeading')}</h2>
            {schedules && <TableSchema schedules={schedules} />}
          </div>
          <h2 className='card-title px-6 mb-2'>{t('productsHeading')}</h2>
          <div className='px-2'>
            <SellerProductsBySection sellerId={seller._id} initialProducts={products} />
          </div>
        </DetailView>
        <ContactBar>
          <WhatsAppContactLink
            place='seller_page'
            seller={seller}
            message={t('whatsappMessage', { seller: seller.businessName ?? '' })}
            className='btn btn-primary flex-1 flex-nowrap'
            referrerPolicy='no-referrer'
          >
            <TbBrandWhatsapp className='size-6 shrink-0' /> {t('whatsapp')}
          </WhatsAppContactLink>
        </ContactBar>
      </dialog>
    </div>
  );
}
