'use client';
import { logger } from '@/lib/logger';
import { getSellers } from '@/services/sellerService';
import React, { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import LoadError from '@/components/general/LoadError';
import EmptyUniversity from '@/components/university/EmptyUniversity';
import SellerCard from '@/components/seller/index/SellerCard';
import { useModalStack } from '@/components/modals/ModalStack';
import { useUniversity } from '@/context/UniversityContext';

// The public seller listing. Nothing more.
//
// T-106: this used to be two components in one. An admin got a second layout
// with an approve/reject toggle per card, and everybody else got the same list
// with the unapproved sellers filtered out in the browser. Both are gone:
//
//  - The approval UI lives only at /admin/sellers now. That panel already had
//    the same toggle, reads GET /api/sellers/admin (gated by the middleware's
//    /api/(.*)/admin(.*) matcher) and shows registration date and status, which
//    this grid never did. There was no reason for a second, worse copy of it.
//  - The `approved` filter moved into the Mongo query in GET /api/sellers. It
//    was the client-side filter here that forced that endpoint - public and
//    unauthenticated - to ship the whole pending queue to every visitor so that
//    an admin's copy of this page could filter it back in. A render decision
//    was standing in for an authorisation boundary.
//
// So there is no `isAdmin` branch left, and no reason for this component to
// know who is looking: the server already decided what it may see.
export default function SellerGrid({ section = 'antojos' }) {
  // null until the first answer. T-163: the server renders this grid too, and
  // an empty list would put "no sellers" in its HTML.
  // T-219: with the list it answers, so the previous university's answer is
  // never shown under the name of this one.
  const [answer, setAnswer] = useState(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const { university } = useUniversity();
  const sellers =
    answer?.university === university && answer.section === section ? answer.sellers : null;
  const t = useTranslations('SellerGrid');
  // T-167c: the layout's modal stack (?vendedor=), instead of its own
  // SellerModalHandler. The list already carries each seller's schedules.
  const { openSeller } = useModalStack();

  useEffect(() => {
    // A slow answer for the previous university must not replace this one's.
    // On a first load there are two requests when the saved university is not
    // the default (see useLocalStorage).
    let stale = false;

    async function fetchSellers() {
      try {
        const data = await getSellers(university, section);
        if (!stale) setAnswer({ university, section, sellers: data.sellers });
      } catch (error) {
        if (stale) return;
        logger.error('Error fetching sellers:', error);
        setAnswer(null);
        setFailed(true);
      }
    }

    fetchSellers();
    return () => {
      stale = true;
      // The next request is for another list, or a retry: back to loading.
      setFailed(false);
    };
  }, [university, section, attempt]);

  if (failed) {
    return <LoadError message={t('loadError')} onRetry={() => setAttempt(attempt + 1)} />;
  }

  if (!sellers) {
    return (
      <div className='flex justify-center'>
        <span className='loading loading-infinity loading-lg bg-primary-orange'></span>
      </div>
    );
  }

  return (
    <div className='flex flex-col gap-4'>
      {sellers.length === 0 ? (
        <EmptyUniversity
          message={t(section === 'marketplace' ? 'emptyMarketplace' : 'emptyAntojos', {
            university,
          })}
        />
      ) : (
        <div className='grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 md:gap-3'>
          {sellers.map(seller => (
            <SellerCard key={seller._id} seller={seller} onOpen={() => openSeller(seller)} />
          ))}
        </div>
      )}
    </div>
  );
}
