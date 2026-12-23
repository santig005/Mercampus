'use client';
import { logger } from '@/lib/logger';

import { getProducts } from '@/services/productService';
import LoadError from '@/components/general/LoadError';
import EmptyUniversity from '@/components/university/EmptyUniversity';
import ProductCard from '@/components/products/ProductCard';
import { useModalStack } from '@/components/modals/ModalStack';
import { useTranslations } from 'next-intl';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useAutoAnimate } from '@formkit/auto-animate/react';
import { useInView } from 'react-intersection-observer';
import { useRouter, useSearchParams } from 'next/navigation';
import { useUniversity } from '@/context/UniversityContext';
import { useCategoryLabel } from '@/utils/hooks/useCategoryLabel';
import { useLocalStorage } from '@/utils/hooks/useLocalStorage';
import { listingFilters, listingKey, PAGE_SIZE } from '@/lib/product-listing';

// T-70: the sort options GET /api/products exposes (see SORT_CONFIGS).
// 'default' keeps the historical order (available first); the rest were added
// by that task. `value` is the wire contract with the API and stays as-is;
// `labelKey` (T-81) is only how the display text is looked up in messages/
// {es,en}.json under the ProductGrid namespace.
const SORT_OPTIONS = [
  { value: 'default', labelKey: 'sortOptions.default' },
  { value: 'newest', labelKey: 'sortOptions.newest' },
  { value: 'price_asc', labelKey: 'sortOptions.priceAsc' },
  { value: 'price_desc', labelKey: 'sortOptions.priceDesc' },
];

// T-123: either or both. Both selected is the default and is written as no
// `availability` param at all, so every link shared before this task still
// means "everything".
// T-128: `activeClass` gives each option its own selected-state color
// (soft brand-toned green/red, see public/css/main.css) instead of both
// sharing `category-active`'s single brand-orange tint.
const AVAILABILITY_OPTIONS = [
  {
    value: 'available',
    labelKey: 'availabilityOptions.available',
    activeClass: 'availability-active-available',
  },
  {
    value: 'unavailable',
    labelKey: 'availabilityOptions.unavailable',
    activeClass: 'availability-active-unavailable',
  },
];

// Whether the sentinel is on screen once the list has stopped animating.
//
// useAutoAnimate animates the list container itself, not only the cards: when
// its children change, auto-animate's remain() runs a WAAPI animation on the
// container's `height`, from what it held before (the loading spinner) to the
// new page. For those ~250 ms the container is short, the cards overflow it,
// and the sentinel - its next sibling - sits just under where the spinner was,
// on screen. The observer reports that frame and "load more" fired with nobody
// scrolling. Measured with an instrumented e2e run: the sentinel inserted at
// y=1760 under 12 cards, reported intersecting at y=368 16 ms later, page 2
// requested at once. It happened on agent/develop in 1 of 3 runs; T-123's
// changes made it 3 of 3, which is how scroll-infinito.spec.js caught it.
//
// So the observer's word is confirmed after the list's animations finish (a
// real condition, not a timeout), with a fresh one-shot observation - the same
// check, clipping included, that useInView's own observer makes.
function isInViewOnceSettled(list, sentinel) {
  if (!list || !sentinel) return Promise.resolve(false);

  const running =
    typeof list.getAnimations === 'function' ? list.getAnimations({ subtree: true }) : [];

  return Promise.all(running.map(animation => animation.finished.catch(() => {}))).then(
    () =>
      new Promise(resolve => {
        if (!sentinel.isConnected) {
          resolve(false);
          return;
        }
        const observer = new IntersectionObserver(([entry]) => {
          observer.disconnect();
          resolve(entry.isIntersecting);
        });
        observer.observe(sentinel);
      })
  );
}

// T-31: a listing at its first page. `initialPage` is the one the server
// rendered with the current URL (getFirstPage.ts); it is used when it answers
// this query and has not been offered before. Going back to a query by hand
// (sort, university) finds the same old page, and asks again instead.
function startList(queryKey, initialPage, offeredPage) {
  const fromServer = initialPage?.key === queryKey && initialPage !== offeredPage;
  return {
    queryKey,
    offeredPage: initialPage,
    fromServer,
    products: fromServer ? initialPage.products : [],
    cursor: fromServer ? initialPage.nextCursor : null,
    hasMore: fromServer ? Boolean(initialPage.nextCursor) : true,
    // T-163: `false` with no products would say "no products" for a moment.
    loading: !fromServer,
    loadingMore: false,
    // T-200: which request failed, so "it failed" never reads as "no products".
    failed: false,
    failedMore: false,
    attempt: 0,
  };
}

export default function ProductGrid({
  sellerIdParam = '',
  section = 'antojos',
  initialPage = null,
  onClearFilters,
}) {
  const t = useTranslations('ProductGrid');
  // Local state, not a query param: SearchBox rebuilds the URL from scratch
  // on every keystroke (see SearchBox.jsx) and would wipe out any param it
  // doesn't know about, so a `sort` in the URL would vanish as you type.
  const [sort, setSort] = useState('default');
  const [parent] = useAutoAnimate();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { openProduct } = useModalStack();
  const { university } = useUniversity();
  const { ref: sentinelRef, inView } = useInView();

  // Both callback refs above hand the element to their library only; these
  // keep a handle for isInViewOnceSettled().
  const listRef = useRef(null);
  const sentinelElement = useRef(null);
  const setListRef = useCallback(
    node => {
      listRef.current = node;
      parent(node);
    },
    [parent]
  );
  const setSentinelRef = useCallback(
    node => {
      sentinelElement.current = node;
      sentinelRef(node);
    },
    [sentinelRef]
  );

  // Drops a fetch's response if the filters already changed by the time it
  // comes back: without this, a "load more" fired just before switching
  // filters could overwrite the new page's cursor with the old one's.
  const requestId = useRef(0);

  // Read the filters from the URL
  // T-123: availability is in the URL, like search (T-92), so a filtered view
  // can be shared. SearchBox knows this param and keeps it.
  const { product, category, availability, ...filters } = listingFilters(searchParams);
  const sellerId = filters.sellerId || sellerIdParam;

  const isAvailabilitySelected = value => availability === 'all' || availability === value;

  const toggleAvailability = value => {
    let next;
    if (availability === 'all') {
      // Deselecting one leaves the other.
      next = value === 'available' ? 'unavailable' : 'available';
    } else if (availability === value) {
      // The last selected option stays selected: "neither" would list nothing.
      return;
    } else {
      next = 'all';
    }

    const params = new URLSearchParams(searchParams.toString());
    if (next === 'all') {
      params.delete('availability');
    } else {
      params.set('availability', next);
    }
    router.replace(`?${params.toString()}`, { scroll: false });
  };

  const categoryLabel = useCategoryLabel();
  // CategoryGrid applies the remembered one again on the next visit.
  const [, rememberCategory] = useLocalStorage(`category_${section}`, 'Todos');

  // T-219: what narrows the list, in words. With none of it, an empty list
  // means that the university has nothing yet.
  const activeFilters = [
    product && `“${product}”`,
    category && categoryLabel(category),
    sellerId && t('filterSeller'),
    ...AVAILABILITY_OPTIONS.filter(option => option.value === availability).map(option =>
      t(option.labelKey)
    ),
  ].filter(Boolean);

  const clearFilters = () => {
    const params = new URLSearchParams(searchParams.toString());
    for (const name of ['product', 'category', 'sellerId', 'availability']) params.delete(name);
    rememberCategory('Todos');
    onClearFilters?.();
    router.push(`?${params.toString()}`);
  };

  const query = { product, category, sellerId, availability, university, section, sort };
  const queryKey = listingKey(query);

  // Changing a filter restarts the listing from the first page. During render,
  // not in an effect, so the previous query's products are never painted under
  // the new filters.
  const [savedList, setList] = useState(() => startList(queryKey, initialPage));
  let list = savedList;
  if (list.queryKey !== queryKey) {
    list = startList(queryKey, initialPage, savedList.offeredPage);
    setList(list);
  }
  const { products, cursor, hasMore, loading, loadingMore, fromServer, failed, failedMore, attempt } =
    list;

  useEffect(() => {
    // Also when there is nothing to fetch: it drops what is still in flight.
    const thisRequest = ++requestId.current;
    if (fromServer) return;

    getProducts({ ...query, limit: PAGE_SIZE })
      .then(({ products, nextCursor }) => {
        if (thisRequest !== requestId.current) return;
        setList(current => ({
          ...current,
          products,
          cursor: nextCursor,
          hasMore: Boolean(nextCursor),
          loading: false,
        }));
      })
      .catch(error => {
        if (thisRequest !== requestId.current) return;
        logger.error('Error loading products:', error);
        setList(current => ({ ...current, hasMore: false, loading: false, failed: true }));
      });
    // queryKey stands for `query`, a new object on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryKey, fromServer, attempt]);

  const retryFirstPage = () =>
    setList(current => ({
      ...current,
      loading: true,
      failed: false,
      attempt: current.attempt + 1,
    }));

  const loadMore = () => {
    const thisRequest = requestId.current;
    setList(current => ({ ...current, loadingMore: true, failedMore: false }));

    getProducts({ ...query, limit: PAGE_SIZE, cursor })
      .then(({ products: nextProducts, nextCursor }) => {
        if (thisRequest !== requestId.current) return;
        setList(current => ({
          ...current,
          products: [...current.products, ...nextProducts],
          cursor: nextCursor,
          hasMore: Boolean(nextCursor),
          loadingMore: false,
        }));
      })
      .catch(error => {
        if (thisRequest !== requestId.current) return;
        logger.error('Error loading more products:', error);
        setList(current => ({ ...current, loadingMore: false, failedMore: true }));
      });
  };

  // Infinite scroll: asks for the next page when the sentinel at the bottom
  // comes into view. It depends on hasMore/loading/loadingMore so it fires
  // again after each loaded page while the sentinel stays visible (short
  // listings that fit entirely in the window without any real scrolling).
  // After a failure it waits for the retry button instead of asking in a loop.
  useEffect(() => {
    if (!inView || !hasMore || loading || loadingMore || failedMore) return;

    // Only the wait is cancelled: once the request is out, requestId decides
    // what happens to its response, as before.
    let cancelled = false;
    const thisRequest = requestId.current;

    isInViewOnceSettled(listRef.current, sentinelElement.current).then(stillInView => {
      if (cancelled || !stillInView || thisRequest !== requestId.current) return;
      loadMore();
    });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inView, hasMore, loading, loadingMore, failedMore, cursor, queryKey]);

  return (
    <div className=''>
      <div className='flex flex-wrap items-center justify-between gap-2 px-2 pb-2'>
        <div
          className='flex gap-2'
          role='group'
          aria-label={t('filterAvailabilityLabel')}
        >
          {AVAILABILITY_OPTIONS.map(option => {
            const selected = isAvailabilitySelected(option.value);
            return (
              <button
                key={option.value}
                type='button'
                aria-pressed={selected}
                className={`btn btn-sm rounded-full ${
                  selected ? option.activeClass : 'bg-base-100 text-base-content'
                }`}
                onClick={() => toggleAvailability(option.value)}
              >
                {t(option.labelKey)}
              </button>
            );
          })}
        </div>
        <select
          className='select select-bordered select-sm'
          aria-label={t('sortLabel')}
          value={sort}
          onChange={e => setSort(e.target.value)}
        >
          {SORT_OPTIONS.map(option => (
            <option key={option.value} value={option.value}>
              {t(option.labelKey)}
            </option>
          ))}
        </select>
      </div>
      {/* T-215: a card needs 340px. What is not a card takes the whole row. */}
      <div
        className='flex flex-col gap-2 md:grid md:grid-cols-2 md:gap-3 xl:grid-cols-3'
        ref={setListRef}
      >
        {loading ? (
          <div className='col-span-full flex justify-center'>
            <span className='loading loading-infinity loading-lg bg-primary-orange'></span>
          </div>
        ) : products?.length > 0 ? (
          products?.map(product => (
            <ProductCard
              key={product._id}
              product={product}
              // T-167: the layout's modal stack, which puts ?producto=<id>
              // in the URL so the browser's back button closes it. This
              // used to branch on `sellerId` to reuse a 'secondary'
              // dialog; no caller passes one (the prop or ?sellerId=),
              // and a seller's own list is SellerProductsBySection.
              onOpen={() => openProduct(product)}
            />
          ))
        ) : failed ? null : activeFilters.length > 0 ? (
          <div className='col-span-full flex w-full flex-col items-center gap-4 px-2 py-8 text-center'>
            <p className='max-w-full break-words'>
              {t('noResults', { university, filters: activeFilters.join(', ') })}
            </p>
            <button type='button' className='btn btn-secondary' onClick={clearFilters}>
              {t('clearFilters')}
            </button>
          </div>
        ) : (
          <div className='col-span-full'>
            <EmptyUniversity
              message={t(section === 'marketplace' ? 'emptyMarketplace' : 'emptyAntojos', {
                university,
              })}
            />
          </div>
        )}
      </div>
      {/* Not inside the list: auto-animate puts what it removes back for its
          exit, and a returning alert is announced again. */}
      {failed && <LoadError message={t('loadError')} onRetry={retryFirstPage} />}
      {!loading && hasMore && (
        <div ref={setSentinelRef} className='flex justify-center py-4'>
          {loadingMore && (
            <span className='loading loading-spinner loading-md'></span>
          )}
        </div>
      )}
      {failedMore && <LoadError message={t('loadMoreError')} onRetry={loadMore} />}
    </div>
  );
}
