'use client';
import SellerGrid from '@/components/seller/index/SellerGrid';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

// T-212: out of src/app/[locale]/antojos/sellers/list/page.jsx, so that page can
// be a Server Component and have metadata (same reason as AntojosListing).
export default function SellerListing() {
  const [selectedSection, setSelectedSection] = useState('antojos');
  const t = useTranslations('SellerList');

  const handleSectionChange = (section) => {
    setSelectedSection(section);
  };

  return (
    <div className='p-2'>
      <h2 className='text-2xl font-bold text-center text-white bg-gradient-to-r from-red-500 to-[#FF7622] py-4 px-6 rounded-lg shadow-lg hover:scale-105 transition-transform duration-300 mt-4 mb-8'>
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

      <SellerGrid section={selectedSection} />
    </div>
  );
}
