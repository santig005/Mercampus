'use client';
import SellerGrid from '@/components/seller/index/SellerGrid';
import UniversityQuestion from '@/components/university/UniversityQuestion';
import { useTranslations } from 'next-intl';
import { useId, useRef, useState } from 'react';

// T-81 (seller profile zone): moved from src/app/antojos/sellers/list/page.jsx
// (deleted) - '/antojos/sellers/list' is a `static` LOCALIZED_ROUTES entry
// (src/i18n/routing.ts), exact path only, same treatment as the listing
// zone's own index pages. It nests under the existing (already-duplicated)
// src/app/[locale]/antojos/layout.jsx, so no new layout was needed.
function Sellers() {
  const [selectedSection, setSelectedSection] = useState('antojos');
  const t = useTranslations('SellerList');
  const list = useRef(null);
  const headingId = useId();

  const handleSectionChange = (section) => {
    setSelectedSection(section);
  };

  return (
    <div className='p-2'>
      <h2 id={headingId} className='text-2xl font-bold text-center text-white bg-gradient-to-r from-red-500 to-[#FF7622] py-4 px-6 rounded-lg shadow-lg hover:scale-105 transition-transform duration-300 mt-4 mb-8'>
        {selectedSection === 'antojos' ? (
          <>{t('headingAntojosLead')} <span className='text-yellow-300'>{t('headingAntojosHighlight')}</span> {t('headingAntojosTail')}</>
        ) : (
          <>{t('headingMarketplaceLead')} <span className='text-yellow-300'>{t('headingMarketplaceHighlight')}</span> {t('headingMarketplaceTail')}</>
        )}
      </h2>

      {/* Section selector */}
      <div className='flex justify-center mb-6'>
        <div className='bg-base-100 rounded-lg p-1 shadow-md'>
          <button
            onClick={() => handleSectionChange('antojos')}
            className={`btn ${
              selectedSection === 'antojos'
                ? 'btn-primary'
                : 'btn-ghost'
            }`}
          >
            {t('antojosTab')}
          </button>
          <button
            onClick={() => handleSectionChange('marketplace')}
            className={`btn ${
              selectedSection === 'marketplace'
                ? 'btn-primary'
                : 'btn-ghost'
            }`}
          >
            {t('marketplaceTab')}
          </button>
        </div>
      </div>

      <div className='flex flex-col gap-4'>
        <UniversityQuestion listRef={list} />
        <section ref={list} tabIndex={-1} aria-labelledby={headingId}>
          <SellerGrid section={selectedSection} />
        </section>
      </div>
    </div>
  );
}

export default Sellers;
