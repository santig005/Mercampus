'use client';
import { logger } from '@/lib/logger';
import React, { useEffect, useState } from 'react';
import { getSellerProducts } from '@/services/productService';
import LoadError from '@/components/general/LoadError';
import ProductCard from '@/components/products/ProductCard';
import { useModalStack } from '@/components/modals/ModalStack';
import { useTranslations } from 'next-intl';

// `initialProducts`: the list when the server already read it (SellerPage,
// T-31b). Without it, this asks the API.
export default function SellerProductsBySection({ sellerId, initialProducts = null }) {
  const t = useTranslations('SellerProductsBySection');
  const [fetched, setProducts] = useState([]);
  const [fetching, setLoading] = useState(true);
  const products = initialProducts ?? fetched;
  const loading = !initialProducts && fetching;
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  // T-167b: the layout's modal stack. This used to wrap the list in its own
  // ProductModalHandler - a whole ProductModal, with its own nested
  // SellerModal, inside every seller modal - and refetch at every level.
  const { openProduct } = useModalStack();

  useEffect(() => {
    // T-204: an answer for a seller no longer shown is dropped.
    let current = true;
    async function fetchProducts() {
      try {
        setLoading(true);
        setFailed(false);
        // Every product of this seller (no section filter)
        const response = await getSellerProducts(sellerId);
        if (current) setProducts(response.products || []);
      } catch (error) {
        logger.error('Error fetching seller products:', error);
        if (!current) return;
        setProducts([]);
        setFailed(true);
      } finally {
        if (current) setLoading(false);
      }
    }

    if (sellerId && !initialProducts) {
      fetchProducts();
    }
    return () => {
      current = false;
    };
  }, [sellerId, initialProducts, attempt]);

  if (loading) {
    return (
      <div className='flex justify-center items-center py-8'>
        <span className='loading loading-spinner loading-md'></span>
      </div>
    );
  }

  if (failed) {
    return <LoadError message={t('loadError')} onRetry={() => setAttempt(attempt + 1)} />;
  }

  if (!products || products.length === 0) {
    // T-73: dark:text-base-content/70 - this block sits inside SellerModal's
    // or SellerPage's bg-primary/dark:bg-base-100.
    return (
      <div className='text-center py-8 text-gray-500 dark:text-base-content/70'>
        <p>{t('empty')}</p>
      </div>
    );
  }

  // Group the products by section
  const productsBySection = products.reduce((acc, product) => {
    const section = product.section || 'antojos';
    if (!acc[section]) {
      acc[section] = [];
    }
    acc[section].push(product);
    return acc;
  }, {});

  // Order the sections so antojos comes first
  const sortedSections = Object.entries(productsBySection).sort(([a], [b]) => {
    if (a === 'antojos') return -1;
    if (b === 'antojos') return 1;
    return a.localeCompare(b);
  });

  return (
    <div className='space-y-6'>
      {sortedSections.map(([section, sectionProducts]) => (
        <div key={section}>
          <h3 className='text-lg font-bold mb-3 text-gray-800 dark:text-base-content px-6'>
            {t(section === 'antojos' ? 'antojosHeading' : 'marketplaceHeading', {
              count: sectionProducts.length,
            })}
          </h3>
          <div className='space-y-3 px-2'>
            {sectionProducts.map(product => (
              <ProductCard
                key={product._id}
                product={product}
                onOpen={() => openProduct(product)}
                showStore={false}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
