import { compressImageForUpload } from '@/lib/compressImageForUpload';
import { logger } from '@/lib/logger';
import { useTranslations } from 'next-intl';
import SubmitButton from '@/components/general/SubmitButton';
import React, { useRef, useState } from 'react';

export default function ImageGrid({
  initialImages,
  onUpdateImages,
  nameFolder,
  title,
  maxImages,
}) {
  // T-81: shared by the seller's forms, migrated and not; the root layout's
  // NextIntlClientProvider covers both, so the unmigrated ones get Spanish.
  const t = useTranslations('ImageGrid');
  const [images, setImages] = useState(initialImages || []);
  const [loading, setLoading] = useState(false);
  const [removingIndex, setRemovingIndex] = useState(null);
  // T-116b: the fileId each upload in this session returned, keyed by URL, and
  // sent on delete - ImageKit's search lags an upload by several seconds, so a
  // photo removed right after picking it would otherwise answer 404 and stay
  // in ImageKit. Images that came in through initialImages have none and are
  // resolved by URL, as before. The parent still receives plain URLs.
  const uploadedFileIds = useRef(new Map());

  const handleAddImage = async (event) => {
    if (maxImages && images.length >= maxImages) {
      return;
    }
    const file = event.target.files[0];
    if (!file) return;
    // Reset so picking the same file again (e.g. after it was rejected below)
    // still fires onChange.
    event.target.value = '';

    setLoading(true);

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
      setLoading(false);
      alert(t('tooLarge'));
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
      onUpdateImages(updatedImages); // Update parent component
    } catch (error) {
      logger.error('Error uploading image:', error);
      alert(t('uploadFailed'));
    } finally {
      setLoading(false);
    }
  };

  const handleRemoveImage = async (index) => {
    if (removingIndex !== null || loading) return;
    setRemovingIndex(index);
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
      onUpdateImages(updatedImages);
    } catch (error) {
      logger.error('Error eliminando imagen:', error);
      alert(t('deleteFailed'));
    } finally {
      setRemovingIndex(null);
    }
  };

  return (
    <div>
      <h3 className='text-lg font-semibold mb-4'>{title}</h3>
      <div className='grid grid-cols-3 gap-4'>
        {images.map((image, index) => (
          <div
            key={index}
            className='relative w-full max-w-32 aspect-square border rounded-md overflow-hidden'
          >
            <img
              src={image}
              alt={t('imageAlt', { index: index + 1 })}
              className='w-full h-full object-cover'
            />
            {/* 6px from the corner: the box clips the button's 44px touch area. */}
            <div className='absolute top-1.5 right-1.5'>
              <SubmitButton
                type='button'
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
          <div className='w-full max-w-32 aspect-square border-2 border-dashed border-base-300 flex items-center justify-center rounded-md'>
            {loading ? (
              <p className='text-sm text-gray-500 dark:text-base-content/70'>{t('uploading')}</p>
            ) : (
              <label className='cursor-pointer'>
                <span className='text-gray-500 dark:text-base-content/70 text-sm font-medium'>
                  {t('add')}
                </span>
                <input
                  type='file'
                  className='hidden'
                  accept='image/*'
                  onChange={handleAddImage}
                  disabled={removingIndex !== null}
                />
              </label>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
