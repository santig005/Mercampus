'use client';

import AvailabilityBadge from '@/components/availability/AvailabilityBadge';
import WhatsAppContactLink from '@/components/contact/WhatsAppContactLink';
import Carousel from '@/components/Carousel';
import TableSchema from '@/components/seller/index/table/TableSchema';
import { useModalStack } from '@/components/modals/ModalStack';
import ContactBar, { CONTACT_DIALOG } from '@/components/detail/ContactBar';
import DetailActions from '@/components/detail/DetailActions';
import DetailView from '@/components/detail/DetailView';
import { useSuggestedUniversity } from '@/context/UniversityContext';
import { localizedHref } from '@/i18n/routing';
import { parseIfJSON, priceFormat } from '@/utils/utilFn';
import { useLocale, useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { TbBrandWhatsapp } from 'react-icons/tb';

// `product` is GET /api/products/[id]'s answer, read on the server (T-31b).
const ProductPage = ({ product, section = 'antojos' }) => {
  const { sellerId: seller, schedules } = product;
  // T-167c: the seller opens through the layout's modal stack (?vendedor=),
  // so the back button closes it - it used to be a nested SellerModal opened
  // by element id, one more copy of the dialog on the page.
  const { openSeller } = useModalStack();
  useSuggestedUniversity(seller.university);

  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations('ProductPage');

  return (
    <div>
      <dialog id='product_modal' className={`${CONTACT_DIALOG} modal-open !bg-base-200`}>
        <DetailView
          backLabel={t('back')}
          // localizedHref: the English page goes back to the English list (T-81).
          onBack={() => router.push(localizedHref(`/${section}`, locale))}
          photo={
            product.images && (
              <Carousel
                key={product._id}
                images={product.images}
                _id={product._id}
                name={product.name}
              />
            )
          }
        >
          <div className='flex flex-col px-6 gap-1'>
            <h1 className='text-lg font-semibold break-words'>{product.name}</h1>
            <AvailabilityBadge
              availability={product.availability}
              status={product.availabilityStatus}
            />
          </div>
          <p className='text-[14px] text-secondary px-6 text-balance whitespace-pre-wrap'>
            {parseIfJSON(product.description)}
          </p>
          <button
            type='button'
            className='btn mx-6 max-w-[calc(100%-3rem)] flex-nowrap self-start'
            onClick={() => openSeller({ ...seller, schedules })}
          >
            <div className='rounded-full size-10 shrink-0 overflow-hidden'>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className='img-full' src={seller.logo} alt={t('sellerLogoAlt')} />
            </div>
            <p className='my-card-subtitle !text-[14px] truncate'>{seller.businessName}</p>
          </button>
          <DetailActions type='product' item={product} />
          <div className='mt-2'>
            <h2 className='card-title px-6'>{t('scheduleHeading')}</h2>
            {schedules && <TableSchema schedules={schedules} />}
          </div>
        </DetailView>
        <ContactBar>
          <p className='text-lg font-bold whitespace-nowrap'>{priceFormat(product.price)}</p>
          <WhatsAppContactLink
            place='product_page'
            seller={seller}
            product={product}
            message={t('whatsappMessage', {
              seller: seller?.businessName || t('defaultSellerGreeting'),
              product: product.name,
            })}
            className='btn btn-primary ml-auto flex-1 flex-nowrap px-3 sm:max-w-sm'
            aria-label={t('contactWhatsappAria', {
              seller: seller?.businessName || t('defaultSeller'),
            })}
          >
            <TbBrandWhatsapp className='size-6 shrink-0' /> {t('contactWhatsapp')}
          </WhatsAppContactLink>
        </ContactBar>
      </dialog>
    </div>
  );
};

export default ProductPage;
