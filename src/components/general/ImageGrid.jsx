import { compressImageForUpload } from '@/lib/compressImageForUpload';
import { logger } from '@/lib/logger';
import { useTranslations } from 'next-intl';
import SwitchError from '@/components/availability/SwitchError';
import SubmitButton from '@/components/general/SubmitButton';
import React, { useEffect, useRef, useState } from 'react';

export default function ImageGrid({
  initialImages,
  onUpdateImages,
  // T-217: called with the address of a photo taken out and, if it was uploaded
  // here, its fileId. See usePhotoCleanup.
  onRemoveImage,
  nameFolder,
  title,
  maxImages,
  // T-205: called with true when an upload starts and false when it ends, well
  // or badly, so the form can wait for the photo.
  onUploadingChange,
}) {
  // T-81: shared by the seller's forms, migrated and not; the root layout's
  // NextIntlClientProvider covers both, so the unmigrated ones get Spanish.
  const t = useTranslations('ImageGrid');
  const [images, setImages] = useState(initialImages || []);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const setUploading = uploading => {
    setLoading(uploading);
    onUploadingChange?.(uploading);
  };
  // T-116b: the fileId each upload in this session returned, keyed by URL, and
  // sent on delete - ImageKit's search lags an upload by several seconds, so a
  // photo removed right after picking it would otherwise answer 404 and stay
  // in ImageKit. Images that came in through initialImages have none and are
  // resolved by URL, as before. The parent still receives plain URLs.
  const uploadedFileIds = useRef(new Map());
  const gridRef = useRef(null);
  const addRef = useRef(null);
  // The photo whose button gets focus next: uploading or removing takes away,
  // or disables, the control that was pressed.
  const focusAfter = useRef(null);

  useEffect(() => {
    if (loading || focusAfter.current === null) return;
    const index = focusAfter.current;
    focusAfter.current = null;
    // Leave focus alone if they moved on to another field meanwhile.
    const focused = document.activeElement;
    if (focused !== document.body && !gridRef.current.contains(focused)) return;
    const target =
      gridRef.current.querySelectorAll('[data-remove-photo] button')[index] ?? addRef.current;
    target?.focus({ preventScroll: true });
  }, [images, loading]);

  const handleAddImage = async (event) => {
    if (loading || (maxImages && images.length >= maxImages)) {
      return;
    }
    const file = event.target.files[0];
    if (!file) return;
    // Reset so picking the same file again (e.g. after it was rejected below)
    // still fires onChange.
    event.target.value = '';

    setError(null);
    setUploading(true);

    // T-124a: Vercel rejects any request body over 4.5 MB before our route
    // handler runs, and a modern phone photo can easily be bigger than that.
    // Shrink it here so the upload still has a shot; a file that already
    // fits comes back untouched.
    let uploadFile;
    try {
      uploadFile = await compressImageForUpload(file);
    } catch (error) {
      logger.error('Error compressing image before upload:', error);
      uploadFile = null;
    }

    if (!uploadFile) {
      setUploading(false);
      setError(t('tooLarge'));
      return;
    }

    const formData = new FormData();
    formData.append('file', uploadFile);
    formData.append('folder', nameFolder);

    try {
      const response = await fetch('/api/images', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        throw new Error('Error uploading image');
      }

      const data = await response.json();
      const newImageUrl = data.url;
      if (data.fileId) uploadedFileIds.current.set(newImageUrl, data.fileId);

      const updatedImages = [...images, newImageUrl];
      setImages(updatedImages);
      if (updatedImages.length >= maxImages) focusAfter.current = images.length;
      onUpdateImages(updatedImages); // Update parent component
    } catch (error) {
      logger.error('Error uploading image:', error);
      setError(t('uploadFailed'));
    } finally {
      setUploading(false);
    }
  };

  // T-217: only out of the form. The form deletes the file once it is saved.
  const handleRemoveImage = index => {
    if (loading) return;
    setError(null);
    const imageUrl = images[index];
    const updatedImages = images.filter((_, i) => i !== index);
    setImages(updatedImages);
    focusAfter.current = Infinity; // no such photo: the "add" control
    onUpdateImages(updatedImages);
    onRemoveImage?.(imageUrl, uploadedFileIds.current.get(imageUrl));
  };

  return (
    <div>
      <h3 className='text-lg font-semibold mb-4'>{title}</h3>
      <div ref={gridRef} className='grid grid-cols-3 gap-4'>
        {images.map((image, index) => (
          <div
            key={index}
            className='relative w-full max-w-32 aspect-square border rounded-md overflow-hidden'
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={image}
              alt={t('imageAlt', { index: index + 1 })}
              className='w-full h-full object-cover'
            />
            {/* 6px from the corner: the box clips the button's 44px touch area. */}
            <div data-remove-photo className='absolute top-1.5 right-1.5'>
              <SubmitButton
                type='button'
                aria-label={t('remove', { index: index + 1 })}
                className='btn-danger btn-circle btn-sm'
                onClick={() => handleRemoveImage(index)}
                disabled={loading}
              >
                ✕
              </SubmitButton>
            </div>
          </div>
        ))}

        {/* Botón para agregar imagen */}
        {images.length < maxImages && (
          <div className='relative w-full max-w-32 aspect-square border-2 border-dashed border-base-content/55 flex items-center justify-center rounded-md has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-base-content'>
            <label className={loading ? undefined : 'cursor-pointer'}>
              <span
                className={`text-gray-500 dark:text-base-content/70 text-sm ${loading ? '' : 'font-medium'}`}
              >
                {loading ? t('uploading') : t('add')}
              </span>
              {/* Stays mounted and enabled while uploading, to keep focus. */}
              <input
                ref={addRef}
                type='file'
                className='sr-only'
                accept='image/*'
                aria-label={loading ? t('uploading') : t('addAria')}
                aria-disabled={loading || undefined}
                onClick={event => loading && event.preventDefault()}
                onChange={handleAddImage}
              />
            </label>
          </div>
        )}
      </div>
      {error && (
        <div className='mt-4'>
          <SwitchError>{error}</SwitchError>
        </div>
      )}
    </div>
  );
}
