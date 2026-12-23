'use client';
import { logger } from '@/lib/logger';
import React, { useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { localizedHref } from '@/i18n/routing';
import { getOwnProducts, updateProduct } from '@/services/productService';
import ProductCard from '@/components/products/ProductCard';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import ToggleSwitch from '@/components/availability/ToggleSwitch';
import AvailabilityBadge from '@/components/availability/AvailabilityBadge';
import SwitchError from '@/components/availability/SwitchError';
import LoadError from '@/components/general/LoadError';
import Loading from '@/components/general/Loading';
import { updateSeller } from '@/services/sellerService';
import { useSeller } from '@/context/SellerContext';
import { useCheckSeller } from '@/context/SellerContext';

// T-81 (seller products): moved from src/app/antojos/sellers/products/edit/
// (deleted). Still a Client Component - no `params`; src/app/[locale]/layout.jsx
// already calls setRequestLocale for the whole subtree. Gated by
// isProtectedRoute at both /antojos/sellers/products/edit and its /en twin
// (src/lib/route-guards.ts). Internal navigation to the add-product page and
// to a specific product's edit screen now goes through localizedHref, same
// pattern PR #363 fixed for SidebarBtn - both destinations are migrated too.
export default function EditProductsPage() {
  const [products, setProducts] = useState([]);
  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations('EditProductsPage');

  const [sellerAvailability, setSellerAvailability] = useState(false);
  const [savingSeller, setSavingSeller] = useState(false);
  const [sellerFailed, setSellerFailed] = useState(false);
  // Ids of the products whose switch is being saved, and of those that failed.
  const [savingIds, setSavingIds] = useState([]);
  const [failedIds, setFailedIds] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const { seller, setSeller, loading: sellerLoading } = useSeller();
  const { checkedSeller } = useCheckSeller(
    'sellerApproved',
    '/antojos/sellers/approving'
  );
  useEffect(() => {
    if (!sellerLoading) setSellerAvailability(seller.availability);
  }, [seller, sellerLoading]);

  // Once per seller, not on every change to it: the store's own switch changes
  // it too, and a reload then would undo a product switch still being saved.
  const sellerId = seller?._id;
  useEffect(() => {
    if (!sellerLoading) {
      async function fetchSellerProducts() {
        setIsLoading(true);
        setLoadFailed(false);
        try {
          const response = await getOwnProducts();
          setProducts(response.products);
        } catch (error) {
          logger.error('Error fetching products:', error);
          setLoadFailed(true);
        } finally {
          setIsLoading(false);
        }
      }

      fetchSellerProducts();
    }
  }, [sellerId, sellerLoading, attempt]);

  const setProductAvailability = (id, availability) =>
    setProducts(prevProducts =>
      prevProducts.map(product =>
        product._id === id ? { ...product, availability } : product
      )
    );

  const without = id => ids => ids.filter(other => other !== id);

  const handleAvailabilityToggle = async (id, currentAvailability) => {
    if (savingIds.includes(id)) return;
    setSavingIds(ids => [...ids, id]);
    setFailedIds(without(id));
    setProductAvailability(id, !currentAvailability);
    try {
      // T-112b: no getToken() (or logging it) before the write - updateProduct
      // is a relative browser fetch carrying Clerk's session cookie.
      await updateProduct(id, { availability: !currentAvailability });
    } catch (error) {
      logger.error('Error updating availability:', error);
      // The write may have landed even though its answer did not: ask. Only
      // this product is taken from the answer; another may be mid-save.
      let real = currentAvailability;
      try {
        const response = await getOwnProducts();
        real = response.products.find(product => product._id === id)?.availability ?? real;
      } catch (reloadError) {
        logger.error('Error reloading products:', reloadError);
      }
      setProductAvailability(id, real);
      if (real === currentAvailability) setFailedIds(ids => [...ids, id]);
    }
    setSavingIds(without(id));
  };
  const handleSellerAvailability = async () => {
    if (savingSeller) return;
    const showSellerAvailability = availability => {
      setSellerAvailability(availability);
      setSeller(prev => ({ ...prev, availability }));
    };
    setSavingSeller(true);
    setSellerFailed(false);
    showSellerAvailability(!sellerAvailability);
    try {
      await updateSeller(seller._id, { availability: !sellerAvailability });
    } catch (error) {
      logger.error('Error updating seller availability:', error);
      showSellerAvailability(sellerAvailability);
      setSellerFailed(true);
    }
    setSavingSeller(false);
  };

  if (!checkedSeller) return <Loading />;
  if (isLoading || sellerLoading) return <p>{t('loadingProducts')}</p>;

  return (
    <div className='p-4'>
      <div className='flex justify-between mb-4'>
        <h1 className='text-2xl font-bold mb-4'>{t('heading')}</h1>
        <button
          onClick={() => router.push(localizedHref('/antojos/product/add', locale))}
          className='btn btn-primary'
        >
          {t('addButton')}
        </button>
      </div>

      <h2>{t('instructions')}</h2>
      <div>
        <div className='flex justify-between items-center p-4 bg-base-100 text-base-content rounded-md shadow-md'>
          <div>
            <h3 className='text-lg font-semibold'>{t('myAvailability')}</h3>
            <AvailabilityBadge availability={sellerAvailability} />
          </div>
          <ToggleSwitch
            isOn={sellerAvailability}
            onToggle={handleSellerAvailability}
            label={t('availabilityToggleLabel', {
              name: seller?.businessName || t('yourBusinessFallback'),
              status: t(sellerAvailability ? 'available' : 'unavailable'),
            })}
            disabled={savingSeller}
          />
        </div>
        {sellerFailed && (
          <div className='mt-2'>
            <SwitchError>{t('sellerError')}</SwitchError>
          </div>
        )}

        {loadFailed && (
          <LoadError message={t('loadError')} onRetry={() => setAttempt(attempt + 1)} />
        )}

        {/* Productos agrupados por sección */}
        {(() => {
          // Group the products by section
          const productsBySection = products?.reduce((acc, product) => {
            const section = product.section || 'antojos';
            if (!acc[section]) {
              acc[section] = [];
            }
            acc[section].push(product);
            return acc;
          }, {});

          // Order the sections so antojos comes first
          const sortedSections = Object.entries(productsBySection || {}).sort(([a], [b]) => {
            if (a === 'antojos') return -1;
            if (b === 'antojos') return 1;
            return a.localeCompare(b);
          });

          return sortedSections.map(([section, sectionProducts]) => (
            <div key={section} className='mt-6'>
              <h3 className='text-xl font-bold mb-4 text-gray-800 dark:text-base-content'>
                {section === 'antojos' ? (
                  <>🍕 {t('antojosSectionHeading', { count: sectionProducts.length })}</>
                ) : (
                  <>🛍️ {t('marketplaceSectionHeading', { count: sectionProducts.length })}</>
                )}
              </h3>
              <div className='grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4'>
                {sectionProducts.map(product => (
                  <div
                    key={product._id}
                    className='bg-base-100 text-base-content drop-shadow-md p-2 rounded-md cursor-pointer flex flex-col gap-2'
                  >
                    <Link
                      href={localizedHref(`/antojos/sellers/products/edit/${product._id}`, locale)}
                      className='block'
                    >
                      {/* The card's badge shows availabilityStatus, not
                          availability, so it has to follow the switch too. */}
                      <ProductCard
                        product={{
                          ...product,
                          availabilityStatus: product.availability
                            ? product.statusWhenOn
                            : { state: 'off' },
                        }}
                        variant='embedded'
                        showStore={false}
                      />
                    </Link>
                    <div className='flex justify-between'>
                      <p>{t('availabilityColumnLabel')}</p>
                      <ToggleSwitch
                        isOn={product.availability}
                        onToggle={() =>
                          handleAvailabilityToggle(product._id, product.availability)
                        }
                        label={t('availabilityToggleLabel', {
                          name: product.name,
                          status: t(product.availability ? 'available' : 'unavailable'),
                        })}
                        disabled={savingIds.includes(product._id)}
                      />
                    </div>
                    {failedIds.includes(product._id) && (
                      <SwitchError>{t('productError', { name: product.name })}</SwitchError>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ));
        })()}
      </div>
    </div>
  );
}
