'use client';
import { logger } from '@/lib/logger';
import { useId, useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { localizedHref } from '@/i18n/routing';
import { getCategoriesBySection } from '@/utils/resources/categories';
import { useCategoryLabel } from '@/utils/hooks/useCategoryLabel';
import InputFields from '@/components/auth/register/InputFields';
import FormErrorModal from '@/components/modals/FormErrorModal';
import Loading from '@/components/general/Loading';
import { useCheckSeller } from '@/context/SellerContext';
import RequiredMark from '@/components/general/RequiredMark';
import SubmitButton from '@/components/general/SubmitButton';
import ImageGrid from '@/components/general/ImageGrid';
import UploadWaitNote from '@/components/general/UploadWaitNote';
import Select from 'react-select';
import { usePhotoCleanup } from '@/utils/hooks/usePhotoCleanup';
import { useReactSelectA11y } from '@/utils/hooks/useReactSelectA11y';
import { useReactSelectStyles } from '@/utils/hooks/useReactSelectTheme';
import { APP_HOME } from '@/lib/app-home';
import { labelFields, messageFor, missingProductFields } from '@/lib/form-errors';

// T-81 (seller products): moved from src/app/antojos/product/add/ (deleted).
// Still a Client Component - it is a form with state - so it takes no
// `params`; src/app/[locale]/layout.jsx already calls setRequestLocale for
// the whole subtree. Gated by isProtectedRoute at both /antojos/product/add
// and its /en twin (src/lib/route-guards.ts).
//
// The section labels ("Antojos"/"Marketplace") are translated here - they are
// this form's own interface copy, not what a seller writes. The category
// options underneath (getCategoriesBySection: "Dulces", "Snacks", ...) are
// left as they are, same call the already-migrated listing zone's
// CategoryGrid makes without translating them - app-wide taxonomy, not this
// task's job to relitigate (see ROADMAP.md T-81).
const AddProduct = () => {
  const router = useRouter();
  const locale = useLocale();
  const t = useTranslations('AddProductPage');
  const tErrors = useTranslations('FormErrors');
  const { checkedSeller } = useCheckSeller(
    'sellerApproved',
    '/antojos/sellers/approving'
  );
  const selectStyles = useReactSelectStyles();
  const selectA11y = useReactSelectA11y();
  const { noteRemoved, deleteUnused } = usePhotoCleanup();
  const [formData, setFormData] = useState({
    name: '',
    category: [],
    price: '',
    description: '',
    images: [],
    section: 'antojos', // antojos by default
  });

  const [categories, setCategories] = useState([]); // State for storing categories
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [errorCode, setErrorCode] = useState('');
  // T-119: the API's 400s carry a `fields` array naming exactly what was
  // wrong (see invalidPayload in src/lib/api-response.ts) - this page used to
  // read only `.message` and show the generic "Datos inválidos", which is
  // why a price-format bug looked like an opaque error for ten days (T-115).
  const [fieldErrors, setFieldErrors] = useState([]);
  // T-205: stays beside the selector once the dialog that listed it is closed.
  const [categoryError, setCategoryError] = useState(null);
  const id = useId();

  const fieldLabels = {
    name: t('nameLabel'),
    section: t('sectionLabel'),
    category: t('categoryLabel'),
    price: t('priceLabel'),
    description: t('descriptionLabel'),
    images: t('imagesTitle'),
  };

  const closeErrorModal = () => {
    setErrorCode('');
    setFieldErrors([]);
  };

  // The value is what gets saved and validated; only the label is translated.
  const categoryLabel = useCategoryLabel();
  const categoryOptions = categories.map(category => ({
    value: category,
    label: categoryLabel(category),
  }));

  // Load the categories for the selected section
  useEffect(() => {
    const loadCategories = async () => {
      const categoriesData = await getCategoriesBySection(formData.section);
      setCategories(categoriesData);
    };
    loadCategories();
  }, [formData.section]);

  if (!checkedSeller) return <Loading />;

  const handleCategoryChange = selectedOptions => {
    const selectedValues = selectedOptions
      ? selectedOptions.map(option => option.value)
      : [];
    handleChange({ target: { name: 'category', value: selectedValues } });
    setCategoryError(null);
  };

  const handleChange = e => {
    const { name, value, type, checked } = e.target;
    const newValue = type === 'checkbox' ? checked : value;
    // T-198: from the current state, not this render's - a photo upload keeps
    // an old handler alive for seconds while the seller types.
    setFormData(prev => ({ ...prev, [name]: newValue }));
  };

  const handleSubmit = async e => {
    e.preventDefault();
    if (loading || uploading) return;

    const missing = missingProductFields(formData).map(field => ({
      field,
      message: tErrors(field),
    }));
    setCategoryError(messageFor('category', missing));
    if (missing.length > 0) {
      setErrorCode(tErrors('checkFields'));
      setFieldErrors(labelFields(missing, fieldLabels));
      return;
    }

    setLoading(true);

    // Prepare product data
    const data = {
      name: formData.name,
      section: formData.section,
      category: formData.category,
      price: formData.price,
      description: formData.description,
      images: formData.images, // Save uploaded image URLs
    };

    try {
      const response = await fetch('/api/products', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json', // Set content type to JSON
        },
        body: JSON.stringify(data), // Convert data object to JSON string
      });

      if (response.ok) {
        deleteUnused(data.images);
        router.push(localizedHref(APP_HOME, locale));
        // Stays busy: the form is still on screen while the next page loads,
        // and a second click there would create it twice.
        return;
      } else {
        const errorData = await response.json();
        logger.error('Error:', errorData.message);
        setErrorCode(errorData.message);
        setFieldErrors(labelFields(errorData.fields, fieldLabels));
        setCategoryError(messageFor('category', errorData.fields));
      }
    } catch (error) {
      logger.error('Network Error:', error);
      setErrorCode(t('networkError'));
    }
    setLoading(false);
  };

  const handleImagesUpdate = updatedImages => {
    setFormData(prev => ({ ...prev, images: updatedImages }));
  };

  return (
    <>
      <div className='flex flex-col h-dvh relative'>
        {/* Errors modal. T-127's dark-theme fix and T-119's per-field list
            now live in the shared FormErrorModal (T-134). */}
        <FormErrorModal
          attentionLabel={t('modalAttention')}
          message={errorCode}
          fields={fieldErrors}
          onClose={closeErrorModal}
        />

        {/* content */}
        <div
          id='register-bg'
          className={`h-1/4 bg-[#393939] flex flex-col justify-center items-center sticky top-0 left-0 overflow-hidden`}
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
        <div className='h-3/4 bg-[#393939]'>
          <div className='bg-base-100 text-base-content rounded-t-3xl h-max w-full absolute px-6 pt-6 pb-16'>
            <form onSubmit={handleSubmit} noValidate>
              <div className='flex flex-col gap-7'>
                <p className='text-sm'>{tErrors('requiredHint')}</p>
                <InputFields
                  title={t('nameLabel')}
                  type='text'
                  placeholder={t('namePlaceholder')}
                  value={formData.name}
                  onChange={handleChange}
                  name='name'
                  required
                  markRequired
                />

                <div>
                  <label
                    className='block text-sm font-medium text-gray-700 dark:text-base-content mb-2'
                    htmlFor={`${id}-section`}
                  >
                    {t('sectionLabel')}
                  </label>
                  <Select
                    name='section'
                    inputId={`${id}-section`}
                    options={[
                      { value: 'antojos', label: t('sectionAntojos') },
                      { value: 'marketplace', label: t('sectionMarketplace') }
                    ]}
                    value={{
                      value: formData.section,
                      label: formData.section === 'antojos' ? t('sectionAntojos') : t('sectionMarketplace')
                    }}
                    onChange={(selectedOption) => {
                      setFormData(prev => ({
                        ...prev,
                        section: selectedOption.value,
                        category: [] // Clear the categories when the section changes
                      }));
                      setCategoryError(null);
                    }}
                    className='basic-multi-select w-full'
                    classNamePrefix='Selecciona'
                    isSearchable={false}
                    styles={selectStyles}
                    {...selectA11y}
                  />
                </div>

                <div>
                  <label htmlFor={`${id}-category`}>{t('categoryLabel')}</label> <RequiredMark />
                  <Select
                    isMulti
                    name='category'
                    inputId={`${id}-category`}
                    placeholder={t('categoryPlaceholder')}
                    noOptionsMessage={() => t('categoryNoOptions')}
                    required
                    aria-invalid={Boolean(categoryError)}
                    aria-errormessage={categoryError ? `${id}-category-error` : undefined}
                    options={categoryOptions}
                    value={categoryOptions.filter(option =>
                      formData.category?.includes(option.value)
                    )}
                    onChange={handleCategoryChange}
                    className='basic-multi-select w-full'
                    classNamePrefix='Selecciona'
                    styles={selectStyles}
                    {...selectA11y}
                  />
                  {categoryError && (
                    <p
                      id={`${id}-category-error`}
                      className='mt-1 text-sm text-[#9A3B2A] dark:text-[#E8A28F]'
                    >
                      {categoryError}
                    </p>
                  )}
                </div>
                <InputFields
                  title={t('priceLabel')}
                  type='text'
                  name='price'
                  placeholder={t('pricePlaceholder')}
                  value={formData.price}
                  onChange={handleChange}
                  required
                  markRequired
                />
                <InputFields
                  title={t('descriptionLabel')}
                  type='textarea'
                  placeholder={t('descriptionPlaceholder')}
                  value={formData.description}
                  onChange={handleChange}
                  name='description'
                  required
                  markRequired
                />
                <div>
                  <ImageGrid
                    initialImages={formData.images}
                    onUpdateImages={handleImagesUpdate}
                    onRemoveImage={noteRemoved}
                    nameFolder='products'
                    title={<>{t('imagesTitle')} <RequiredMark /></>}
                    maxImages={5}
                    onUploadingChange={setUploading}
                  />
                </div>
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
    </>
  );
};

export default AddProduct;
