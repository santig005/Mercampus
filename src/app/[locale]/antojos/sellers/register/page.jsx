'use client';
import { logger } from '@/lib/logger';
import { toNationalPhone } from '@/lib/phone';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { localizedHref } from '@/i18n/routing';
import InputFields from '@/components/auth/register/InputFields';
import FormErrorModal from '@/components/modals/FormErrorModal';
import RequiredMark from '@/components/general/RequiredMark';
import SubmitButton from '@/components/general/SubmitButton';
import ImageGrid from '@/components/general/ImageGrid';
import UploadWaitNote from '@/components/general/UploadWaitNote';
import Loading from '@/components/general/Loading';
import { useCheckSeller } from '@/context/SellerContext';
import { useSeller } from '@/context/SellerContext';
import UniGraphicSelector from '@/components/university/UniGraphicSelector';
import { usePhotoCleanup } from '@/utils/hooks/usePhotoCleanup';
import { labelFields, missingSellerFields } from '@/lib/form-errors';
import { buildSellerRegisterPayload } from '@/lib/seller-register-payload';

// T-81 (seller onboarding): moved from src/app/antojos/sellers/register/
// (deleted). Still a Client Component - it is a form with state - so it
// takes no `params`; src/app/[locale]/layout.jsx already calls
// setRequestLocale for the whole subtree. Gated by isProtectedRoute at both
// /antojos/sellers/register and its /en twin (src/lib/route-guards.ts).
const RegisterSeller = () => {
  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations('SellerRegister');
  const tErrors = useTranslations('FormErrors');
  const [sellerData, setSellerData] = useState({
    businessName: '',
    instagramUser: '',
    description: '',
    university: '',
    logo: '',
    slogan: '',
    phoneNumber: '',
    images: [],
  });
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [errorCode, setErrorCode] = useState('');
  // T-134: mirrors product/add's `fieldErrors` (T-119) - the API's 400s name
  // exactly what was wrong in `fields` (see invalidPayload in
  // src/lib/api-response.ts), which this page used to drop on the floor
  // along with the generic message.
  const [fieldErrors, setFieldErrors] = useState([]);
  var { seller, setSeller, dbUser, setDbUser } = useSeller();
  const { checkedSeller } = useCheckSeller('userNotSeller', '');
  const { noteRemoved, deleteUnused } = usePhotoCleanup();

  const fieldLabels = {
    businessName: t('businessNameLabel'),
    description: t('descriptionLabel'),
    slogan: t('sloganLabel'),
    university: t('universityLabel'),
    instagramUser: t('instagramLabel'),
    phoneNumber: t('phoneLabel'),
    logo: t('logoTitle'),
  };

  const closeErrorModal = () => {
    setErrorCode('');
    setFieldErrors([]);
  };

  if (!checkedSeller) return <Loading />;

  const handleChange = e => {
    const { name, value, type, checked } = e.target;

    let newValue = type === 'checkbox' ? checked : value;

    // When the field is "phone" it is normalised before being stored. Simply
    // truncating to the first 10 digits turned a pasted `+57 300 123 4567`
    // into `5730012345`, a 10-digit number the server can no longer tell
    // apart from a good one.
    if (name === 'phoneNumber') {
      newValue = toNationalPhone(value);
    }

    if (name) {
      // T-198: from the current state, not this render's - a photo upload
      // keeps an old handler alive for seconds while the seller types.
      setSellerData(prev => ({ ...prev, [name]: newValue }));
    }
  };

  const handleImagesUpdate = updatedImages => {
    setSellerData(prev => ({ ...prev, images: updatedImages }));
  };

  const handleSubmit = async e => {
    e.preventDefault();
    if (loading || uploading) return;

    const missing = missingSellerFields(sellerData).map(field => ({
      field,
      message: tErrors(field),
    }));
    if (missing.length > 0) {
      setErrorCode(tErrors('checkFields'));
      setFieldErrors(labelFields(missing, fieldLabels));
      return;
    }

    setLoading(true);
    closeErrorModal();

    // T-134: a payload built here, not `sellerData` mutated in place - a
    // rejected submit (or a network error) must leave every field exactly as
    // the seller typed it, and a retry must not stringify the description a
    // second time. See buildSellerRegisterPayload for why.
    const payload = buildSellerRegisterPayload(sellerData);

    try {
      const response = await fetch('/api/sellers', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      if (response.ok) {
        deleteUnused([payload.logo]);
        setSeller(payload);
        setDbUser({ ...dbUser, role: 'seller' });
        router.push(localizedHref('/antojos/sellers/approving', locale));
        // Stays busy: the form is still on screen while the next page loads,
        // and a second click there would create it twice.
        return;
      } else {
        const errorData = await response.json();
        logger.error('Error:', errorData.message);
        setErrorCode(
          response.status === 409 ? t('alreadyRegistered') : errorData.message
        );
        setFieldErrors(labelFields(errorData.fields, fieldLabels));
      }
    } catch (error) {
      logger.error('Network Error:', error);
      setErrorCode(t('networkError'));
    }
    setLoading(false);
  };

  return (
    <div className='h-[836px] relative'>
      {/* T-134: shared with /antojos/product/add (T-119, T-127) instead of a
          third copy. */}
      <FormErrorModal
        attentionLabel={t('modalAttention')}
        message={errorCode}
        fields={fieldErrors}
        onClose={closeErrorModal}
      />
      <div className='h-1/4 sticky top-0 left-0'>
        <div
          id='register-bg'
          className='bg-[#393939] h-full flex flex-col justify-center items-center overflow-hidden'
        >
          {/* <Link href='/' className='btn btn-circle absolute top-4 left-4'>
            <TbChevronLeft className='icon' />
          </Link> */}
          <h2 className='text-2xl font-semibold text-white'>
            {t('heading')}
          </h2>
          <p className='text-white'>
            {t('subtitle')}
          </p>
        </div>
      </div>
      <div className='h-3/4'>
        <div className='relative bg-[#393939]'>
          <div className='bg-base-100 text-base-content rounded-t-3xl h-max w-full px-6 pt-6 pb-16'>
            <form onSubmit={handleSubmit} noValidate>
              <div className='flex flex-col gap-7'>
                <p className='text-sm'>{tErrors('requiredHint')}</p>
                <InputFields
                  title={t('businessNameLabel')}
                  type='text'
                  placeholder={t('businessNamePlaceholder')}
                  value={sellerData.businessName}
                  onChange={handleChange}
                  name='businessName'
                  required
                  markRequired
                />
                <InputFields
                  title={t('descriptionLabel')}
                  type='textarea'
                  placeholder={t('descriptionPlaceholder')}
                  value={sellerData.description}
                  onChange={handleChange}
                  name='description'
                  required
                  markRequired
                />
                <InputFields
                  title={t('sloganLabel')}
                  type='text'
                  placeholder={t('sloganPlaceholder')}
                  value={sellerData.slogan}
                  onChange={handleChange}
                  name='slogan'
                />
                <div>
                  <label>{t('universityLabel')}</label> <RequiredMark />
                  <UniGraphicSelector
                    value={sellerData.university || t('universityPlaceholder')}
                    onUniversityChange={(selected) => setSellerData(prev => ({ ...prev, university: selected }))}
                  />    
                </div>

                <InputFields
                  title={t('instagramLabel')}
                  type='text'
                  placeholder={t('instagramPlaceholder')}
                  value={sellerData.instagramUser}
                  onChange={handleChange}
                  name='instagramUser'
                />

                <InputFields
                  title={t('phoneLabel')}
                  type='tel'
                  placeholder={t('phonePlaceholder')}
                  value={sellerData.phoneNumber}
                  onChange={handleChange}
                  name='phoneNumber'
                  required
                  markRequired
                />
                <ImageGrid
                  initialImages={sellerData.images}
                  onUpdateImages={handleImagesUpdate}
                  onRemoveImage={noteRemoved}
                  nameFolder='sellerlogos'
                  title={t('logoTitle')}
                  maxImages={1}
                  onUploadingChange={setUploading}
                />
                <div>
                  <SubmitButton
                    className='btn-primary w-full'
                    busy={loading}
                    disabled={uploading}
                  >
                    {t('submit')}
                  </SubmitButton>
                  <UploadWaitNote uploading={uploading} />
                </div>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};

export default RegisterSeller;
