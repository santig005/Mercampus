'use client';

import AvailabilityBadge from '@/components/availability/AvailabilityBadge';
import WhatsAppContactLink from '@/components/contact/WhatsAppContactLink';
import Carousel from '@/components/Carousel';
import TableSchema from '@/components/seller/index/table/TableSchema';
import { useModalStack } from '@/components/modals/ModalStack';
import ContactBar, { CONTACT_DIALOG } from '@/components/detail/ContactBar';
import DetailActions from '@/components/detail/DetailActions';
import { localizedHref } from '@/i18n/routing';
import { parseIfJSON, priceFormat } from '@/utils/utilFn';
import { useLocale, useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { TbBrandWhatsapp, TbChevronLeft } from 'react-icons/tb';

// `product` is GET /api/products/[id]'s answer, read on the server (T-31b).
const ProductPage = ({ product, section = 'antojos' }) => {
  const { sellerId: seller, schedules } = product;
  // T-167c: the seller opens through the layout's modal stack (?vendedor=),
  // so the back button closes it - it used to be a nested SellerModal opened
  // by element id, one more copy of the dialog on the page.
  const { openSeller } = useModalStack();

  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations('ProductPage');

  return (
    <div>
      <dialog id='product_modal' className={`${CONTACT_DIALOG} modal-open`}>
        {/* T-73: dark:bg-base-100 - ver la nota en Layout.jsx sobre
            bg-primary (rinde blanco fijo via override en main.css). */}
        <div className='modal-box w-full h-full max-h-none rounded-none bg-primary dark:bg-base-100 p-0 relative'>
          <div className='sticky top-0 left-0'>
            <div className='absolute w-full z-10'>
              <div className='modal-action m-0 justify-between p-2'>
                <button
                  className='btn btn-circle'
                  aria-label={t('back')}
                  onClick={() => {
                    //document.getElementById('product_modal').close();
                    // T-81: was `router.push(\`/${section}\`)`, dropping
                    // the locale on a soft nav from an English page -
                    // the call site PR #363 missed (see ROADMAP.md
                    // T-81). localizedHref only prefixes /antojos and
                    // /marketplace once they are LOCALIZED_ROUTES
                    // entries, which they now are.
                    router.push(localizedHref(`/${section}`, locale));
                  }}
                >
                  <TbChevronLeft className='icon' />
                </button>
              </div>
            </div>
            {product.images && (
              <Carousel
                key={product._id}
                images={product.images}
                _id={product._id}
                name={product.name}
              />
            )}
          </div>

          <div className='relative h-auto bg-inherit'>
            <div className='bg-primary dark:bg-base-100 rounded-t-3xl w-full absolute -top-8 flex flex-col gap-2 pt-6'>
              <div className='flex flex-col pb-6 gap-2'>
                {/* <h2 className='card-title px-6 mt-2'>{product.name}</h2> */}
                <div className='flex flex-col px-6 gap-1'>
                  <h1 className='text-lg font-semibold break-words'>
                    {product.name}
                  </h1>{' '}
                  {/* <span className='text-4xl mx-2'>•</span> */}
                  <AvailabilityBadge
                    availability={product.availability}
                    status={product.availabilityStatus}
                  />
                </div>
                <p className='text-[14px] text-secondary px-6 text-balance whitespace-pre-wrap'>
                  {parseIfJSON(product.description)}
                </p>
                <button
                  // href={`/seller/${seller._id}`}
                  className='btn max-w-min flex-nowrap mx-6'
                  onClick={() =>
                    openSeller({ ...seller, schedules })
                  }
                >
                  <div className='rounded-full size-10 overflow-hidden'>
                    <img
                      className='img-full'
                      src={seller.logo}
                      alt={t('sellerLogoAlt')}
                    />
                  </div>
                  <p className='my-card-subtitle !text-[14px] text-nowrap'>
                    {seller.businessName}
                  </p>
                </button>
                <DetailActions type='product' item={product} canReport />
                <div className=''>
                  <h2 className='card-title px-6'>{t('scheduleHeading')}</h2>
                  {schedules && <TableSchema schedules={schedules} />}
                </div>
              </div>
            </div>
          </div>
        </div>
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
