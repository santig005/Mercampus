import { compressImageForUpload } from '@/lib/compressImageForUpload';
import { logger } from '@/lib/logger';
import { useTranslations } from 'next-intl';
import SwitchError from '@/components/availability/SwitchError';
import SubmitButton from '@/components/general/SubmitButton';
import React, { useEffect, useRef, useState } from 'react';

export default function ImageGrid({
  initialImages,
  onUpdateImages,
  nameFolder,
  title,
  maxImages,
  // T-205: called with 'upload' or 'removal' when one starts and null when it
  // ends, well or badly, so the form can wait for the photo.
  onUploadingChange,
}) {
  // T-81: shared by the seller's forms, migrated and not; the root layout's
  // NextIntlClientProvider covers both, so the unmigrated ones get Spanish.
  const t = useTranslations('ImageGrid');
  const [images, setImages] = useState(initialImages || []);
  const [loading, setLoading] = useState(false);
  const [removingIndex, setRemovingIndex] = useState(null);
  const [error, setError] = useState(null);
  const setUploading = uploading => {
    setLoading(uploading);
    onUploadingChange?.(uploading ? 'upload' : null);
  };
  const setRemoving = index => {
    setRemovingIndex(index);
    onUploadingChange?.(index === null ? null : 'removal');
  };
  // T-116b: the fileId each upload in this session returned, keyed by URL, and
  // sent on delete - ImageKit's search lags an upload by several seconds, so a
  // photo removed right after picking it would otherwise answer 404 and stay
  // in ImageKit. Images that came in through initialImages have none and are
  // resolved by URL, as before. The parent still receives plain URLs.
  const uploadedFileIds = useRef(new Map());
  const gridRef = useRef(null);
  const addRef = useRef(null);
  // The photo whose button gets focus once the current request ends: uploading
  // or removing takes away, or disables, the control that was pressed.
  const focusAfter = useRef(null);

  useEffect(() => {
    if (loading || removingIndex !== null || focusAfter.current === null) return;
    const index = focusAfter.current;
    focusAfter.current = null;
    // Leave focus alone if they moved on to another field meanwhile.
    const focused = document.activeElement;
    if (focused !== document.body && !gridRef.current.contains(focused)) return;
    const target =
      gridRef.current.querySelectorAll('[data-remove-photo] button')[index] ?? addRef.current;
    target?.focus({ preventScroll: true });
  }, [images, loading, removingIndex]);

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

  const handleRemoveImage = async (index) => {
    if (removingIndex !== null || loading) return;
    setError(null);
    setRemoving(index);
    const imageUrl = images[index];
    logger.debug('imageUrl', imageUrl);
    try {
      // T-116: one call with the URL; the server resolves the file itself.
      const responseDelete = await fetch('/api/images', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: imageUrl,
          fileId: uploadedFileIds.current.get(imageUrl),
        }),
      });

      // 403 (not yours alone to delete, e.g. the shared default logo) and 404
      // (no such file) leave the file untouched, but the image still leaves
      // this form: with maxImages={1} a seller holding the default logo could
      // otherwise never replace it. 401 and 5xx mean nothing happened, so the
      // image stays and they can retry.
      if (
        !responseDelete.ok &&
        responseDelete.status !== 403 &&
        responseDelete.status !== 404
      ) {
        throw new Error(`Error al eliminar la imagen (${responseDelete.status})`);
      }

      uploadedFileIds.current.delete(imageUrl);
      // Update state, dropping the image from the array
      const updatedImages = images.filter((_, i) => i !== index);
      setImages(updatedImages);
      focusAfter.current = Infinity; // no such photo: the "add" control
      onUpdateImages(updatedImages);
    } catch (error) {
      logger.error('Error eliminando imagen:', error);
      focusAfter.current = index;
      setError(t('deleteFailed'));
    } finally {
      setRemoving(null);
    }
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
                busy={removingIndex === index}
                disabled={loading || removingIndex !== null}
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
                disabled={removingIndex !== null}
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
