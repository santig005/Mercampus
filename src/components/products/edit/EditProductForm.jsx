'use client';
import { logger } from '@/lib/logger';
import React, { useEffect, useId, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { localizedHref } from '@/i18n/routing';
import { deleteProduct, updateProduct } from '@/services/productService';
import InputFields from '@/components/auth/register/InputFields';
import { useRouter } from 'next/navigation';
import ToggleSwitch from '@/components/availability/ToggleSwitch';
import AvailabilityBadge from '@/components/availability/AvailabilityBadge';
import Loading from '@/components/general/Loading';
import { useCheckSeller } from '@/context/SellerContext';
import { useSeller } from '@/context/SellerContext';
import { getCategoriesBySection } from '@/utils/resources/categories';
import { useCategoryLabel } from '@/utils/hooks/useCategoryLabel';
import FormAlert from '@/components/general/FormAlert';
import RequiredMark from '@/components/general/RequiredMark';
import ConfirmDialog from '@/components/modals/ConfirmDialog';
import SubmitButton from '@/components/general/SubmitButton';
import ImageGrid from '@/components/general/ImageGrid';
import UploadWaitNote from '@/components/general/UploadWaitNote';
import Select from 'react-select';
import { usePhotoCleanup } from '@/utils/hooks/usePhotoCleanup';
import { useReactSelectA11y } from '@/utils/hooks/useReactSelectA11y';
import { useReactSelectStyles } from '@/utils/hooks/useReactSelectTheme';
import { labelFields, messageFor, missingProductFields } from '@/lib/form-errors';

// T-97 (audit finding F28): this was the page itself, and it resolved the
// product on the client - `getProductById(id)` on mount, then
// `response.sellerId._id !== seller?._id` to decide whether the visitor owned
// it. Both jobs moved to the server (see getProductForEdit): the product
// arrives as a prop, already known to belong to this session, so there is no
// load left to fail and no ownership check that can be skipped because the
// request 500'd before returning.
//
// The approval gate stays here, unchanged. Adding, listing and editing
// products are all gated the same way - useCheckSeller sends a seller who is
// not approved to /antojos/sellers/approving - and whether an unapproved
// seller should be allowed to edit is a product decision, not part of fixing
// a 500.
export default function EditProductForm({ product: initialProduct }) {
  const id = initialProduct._id;
  const locale = useLocale();
  const t = useTranslations('EditProductForm');
  const tErrors = useTranslations('FormErrors');
  const [product, setProduct] = useState(initialProduct);
  const [error, setError] = useState(null);
  // null | 'save' | 'delete': one at a time, or a save could land on a product
  // that is being deleted.
  const [pending, setPending] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const deleteButtonRef = useRef(null);
  // T-119: fetchFromApi (browserApi.js) now attaches the failed response's
  // body to the thrown Error, so the per-field `fields` the API already
  // returns (see invalidPayload in src/lib/api-response.ts) can be shown
  // here instead of only the generic message below - the same bug T-115
  // found on the add-product page.
  const [fieldErrors, setFieldErrors] = useState([]);
  const [categoryError, setCategoryError] = useState(null);
  const fieldId = useId();
  const [categories, setCategories] = useState([]);
  const router = useRouter();
  const { seller } = useSeller();
  const { checkedSeller } = useCheckSeller(
    'sellerApproved',
    '/antojos/sellers/approving'
  );
  const selectStyles = useReactSelectStyles();
  const selectA11y = useReactSelectA11y();
  const { noteRemoved, deleteUnused } = usePhotoCleanup();

  // The value is what gets saved and validated; only the label is translated.
  const categoryLabel = useCategoryLabel();
  const categoryOptions = categories.map(category => ({
    value: category,
    label: categoryLabel(category),
  }));

  // Load the categories for the product's section
  useEffect(() => {
    const loadCategories = async () => {
      if (product.section) {
        const categoriesData = await getCategoriesBySection(product.section);
        setCategories(categoriesData);
      }
    };
    loadCategories();
  }, [product.section]);

  const fieldLabels = {
    name: t('nameLabel'),
    section: t('sectionLabel'),
    category: t('categoryLabel'),
    price: t('priceLabel'),
    description: t('descriptionLabel'),
    images: t('imagesTitle'),
  };

  // T-198: from the current state, not this render's - a photo upload keeps an
  // old handler alive for seconds while the seller types.
  const setField = (name, value) =>
    setProduct(prev => ({ ...prev, [name]: value }));

  const handleSubmit = async e => {
    e.preventDefault();
    if (pending || uploading) return;

    const missing = missingProductFields(product).map(field => ({
      field,
      message: tErrors(field),
    }));
    setCategoryError(messageFor('category', missing));
    if (missing.length > 0) {
      setError(tErrors('checkFields'));
      setFieldErrors(labelFields(missing, fieldLabels));
      return;
    }

    setPending('save');
    setError(null);
    try {
      await updateProduct(id, product);
      deleteUnused(product.images);
      router.push(localizedHref('/antojos/sellers/products/edit', locale));
    } catch (error) {
      setPending(null);
      setError(t('updateError'));
      setFieldErrors(labelFields(error?.body?.fields, fieldLabels));
      setCategoryError(messageFor('category', error?.body?.fields));
      logger.error(error);
    }
  };

  const handleCategoryChange = selectedOptions => {
    const selectedValues = selectedOptions
      ? selectedOptions.map(option => option.value)
      : [];
    setField('category', selectedValues);
    setCategoryError(null);
  };

  const handleImagesUpdate = updatedImages => {
    setField('images', updatedImages);
  };
  const handleDeleteProduct = async () => {
    if (pending) return;
    setPending('delete');
    setError(null);
    try {
      await deleteProduct(id);
      // The saved ones go with the product, on the server (T-82).
      deleteUnused(initialProduct.images);
      router.push(localizedHref('/antojos/sellers/products/edit', locale));
    } catch (error) {
      setPending(null);
      setError(t('deleteError'));
      // Deleting has no body to validate, so no `fields` to show - but clear
      // any left over from a failed edit, or they would be shown next to an
      // unrelated delete error.
      setFieldErrors([]);
      logger.error(error);
    }
  };

  if (!checkedSeller || !seller) return <Loading />;

  return (
    <div className='flex flex-col h-dvh relative'>
      <div
        id='register-bg'
        className={`h-1/4 bg-[#393939] flex flex-col justify-center items-center sticky top-0 left-0 overflow-hidden`}
      >
        {/* <Link href='/' className='btn btn-circle absolute top-4 left-4'>
            <TbChevronLeft className='icon' />
          </Link> */}
        <h2 className='text-2xl font-semibold text-white'>{t('heading')}</h2>
        <p className='text-white'>
          {t('subtitle')}
        </p>
      </div>
      <div className='h-3/4 bg-[#393939]'>
        <div className='bg-base-100 text-base-content rounded-t-3xl h-max w-full absolute px-6 pt-6 pb-16'>
          {/* T-97: a failed save or delete used to replace the whole screen
              with `<p>{error}</p>` - the same bare line of text F28 was
              about, taking the seller's unsaved edits with it. It reports
              next to the form now, and the form stays on screen. */}
          {error && <FormAlert message={error} fields={fieldErrors} />}
          <form onSubmit={handleSubmit} noValidate>
            <div className='flex flex-col gap-7'>
              <p className='text-sm'>{tErrors('requiredHint')}</p>
              <InputFields
                title={t('nameLabel')}
                type='text'
                placeholder={t('namePlaceholder')}
                value={product.name}
                onChange={e => setField('name', e.target.value)}
                name='name'
                required
                markRequired
              />

              <div>
                <label
                  className='block text-sm font-medium text-gray-700 dark:text-base-content mb-2'
                  htmlFor={`${fieldId}-section`}
                >
                  {t('sectionLabel')}
                </label>
                <Select
                  name='section'
                  inputId={`${fieldId}-section`}
                  options={[
                    { value: 'antojos', label: t('sectionAntojos') },
                    { value: 'marketplace', label: t('sectionMarketplace') }
                  ]}
                  value={{
                    value: product.section || 'antojos',
                    label: (product.section || 'antojos') === 'antojos'
                      ? t('sectionAntojos')
                      : t('sectionMarketplace')
                  }}
                  onChange={(selectedOption) => {
                    setProduct(prev => ({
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

              <InputFields
                title={t('priceLabel')}
                type='text'
                placeholder={t('pricePlaceholder')}
                value={product.price}
                onChange={e => setField('price', e.target.value)}
                name='price'
                required
                markRequired
              />

              <>
                <p className='text-lg font-semibold mb-2'>
                  {t('availabilityLabel')}
                </p>
                <div className='flex items-center justify-between'>
                  <AvailabilityBadge availability={product.availability} />
                  <div className='flex items-center justify-between mt-2'>
                    <ToggleSwitch
                      isOn={product.availability}
                      onToggle={() =>
                        setField('availability', !product.availability)
                      }
                      label={t('availabilityLabel')}
                    />
                  </div>
                </div>
              </>

              <>
                <div className='flex gap-1 text-lg font-semibold mb-2'>
                  <label htmlFor={`${fieldId}-category`}>{t('categoryLabel')}</label>
                  <RequiredMark />
                </div>
                <div>
                  <Select
                    isMulti
                    name='category'
                    inputId={`${fieldId}-category`}
                    placeholder={t('categoryPlaceholder')}
                    noOptionsMessage={() => t('categoryNoOptions')}
                    required
                    aria-invalid={Boolean(categoryError)}
                    aria-errormessage={categoryError ? `${fieldId}-category-error` : undefined}
                    options={categoryOptions}
                    value={categoryOptions.filter(option =>
                      product.category?.includes(option.value)
                    )}
                    onChange={handleCategoryChange}
                    className='basic-multi-select w-full'
                    classNamePrefix='select'
                    styles={selectStyles}
                    {...selectA11y}
                  />
                  {categoryError && (
                    <p
                      id={`${fieldId}-category-error`}
                      className='mt-1 text-sm text-[#9A3B2A] dark:text-[#E8A28F]'
                    >
                      {categoryError}
                    </p>
                  )}
                </div>
              </>

              {/* T-81: the label text keeps the original "Descripcion" (no
                  accent) - tests/e2e/signed-in/writes.spec.js's
                  getByLabel('Descripcion') pins that exact string, so fixing
                  the missing accent here would break a passing test over a
                  cosmetic typo this task did not set out to touch. */}
              <InputFields
                title={t('descriptionLabel')}
                type='textarea'
                placeholder={t('descriptionPlaceholder')}
                value={product.description}
                onChange={e => setField('description', e.target.value)}
                name='description'
                required
                markRequired
              />
              <ImageGrid
                initialImages={product.images}
                onUpdateImages={handleImagesUpdate}
                onRemoveImage={noteRemoved}
                nameFolder='products'
                title={<>{t('imagesTitle')} <RequiredMark /></>}
                maxImages={5}
                onUploadingChange={setUploading}
              />
              <div className='flex flex-col items-end'>
                <div className='flex justify-end'>
                  <SubmitButton
                    type='button'
                    className='btn-danger mr-4'
                    ref={deleteButtonRef}
                    onClick={() => setConfirmingDelete(true)}
                    busy={pending === 'delete'}
                    disabled={pending === 'save'}
                  >
                    {t('deleteButton')}
                  </SubmitButton>
                  <SubmitButton
                    className='btn-primary'
                    busy={pending === 'save'}
                    disabled={pending === 'delete' || uploading}
                  >
                    {t('saveButton')}
                  </SubmitButton>
                </div>
                <UploadWaitNote uploading={uploading} />
              </div>
            </div>
          </form>
          {confirmingDelete && (
            <ConfirmDialog
              title={t('deleteTitle', { name: initialProduct.name })}
              body={t('deleteBody')}
              confirmLabel={t('deleteConfirm')}
              cancelLabel={t('deleteCancel')}
              onConfirm={handleDeleteProduct}
              onClose={() => {
                setConfirmingDelete(false);
                // By hand: Safari does not focus a button that is tapped, so
                // the browser has nothing to go back to.
                deleteButtonRef.current?.focus();
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
}
