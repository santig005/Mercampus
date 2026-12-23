import { useCallback, useRef } from 'react';

import { normalizeImageUrl } from '@/lib/image-url';
import { logger } from '@/lib/logger';

// The same file can be stored with and without ImageKit's query string.
const fileOf = url => normalizeImageUrl(url) ?? url;

async function deletePhoto(url, fileId) {
  try {
    const response = await fetch('/api/images', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url, fileId }),
      // The page changes right after a save.
      keepalive: true,
    });
    if (response.ok) return;
    // 403 and 404 are expected: the shared default logo, or a file already gone.
    const expected = response.status === 403 || response.status === 404;
    logger[expected ? 'warn' : 'error']('A removed photo was not deleted', {
      status: response.status,
    });
  } catch (error) {
    logger.error('A removed photo was not deleted', error);
  }
}

/**
 * T-217: the photos taken out of a form, deleted only once it is saved. Before
 * that, a seller who left without saving kept a product with a missing photo.
 *
 * `deleteUnused` gets the photos the saved product or store has. It neither
 * waits nor throws: the save is good whatever happens to the files.
 */
export function usePhotoCleanup() {
  const removed = useRef(new Map());

  const noteRemoved = useCallback((url, fileId) => {
    removed.current.set(url, fileId);
  }, []);

  const deleteUnused = useCallback(saved => {
    const inUse = new Set(saved.filter(Boolean).map(fileOf));
    for (const [url, fileId] of removed.current) {
      if (!inUse.has(fileOf(url))) deletePhoto(url, fileId);
    }
    removed.current.clear();
  }, []);

  return { noteRemoved, deleteUnused };
}
