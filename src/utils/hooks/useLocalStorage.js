import { logger } from '@/lib/logger';
import { useCallback, useMemo, useSyncExternalStore } from 'react';

// Raw strings that could not be written (blocked storage, quota exceeded), so
// the choice still holds for this visit.
const unsaved = new Map();
const listeners = new Set();

const subscribe = listener => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

const readRaw = key => {
  if (unsaved.has(key)) return unsaved.get(key);
  try {
    return window.localStorage.getItem(key);
  } catch (error) {
    logger.debug(error);
    return null;
  }
};

const parse = (raw, fallback) => {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw);
  } catch (error) {
    logger.debug(error);
    return fallback;
  }
};

/**
 * What is saved right now. For effects: on the first load of a page, the
 * hook's own value is still `initialValue` when they run.
 */
export const readLocalStorage = (key, initialValue) => parse(readRaw(key), initialValue);

// T-163: these pages are server-rendered, and the server cannot know what a
// visitor saved. This used to read localStorage inside useState's initializer,
// so the first browser render could disagree with the server's HTML (and on
// the server the value was `undefined`, not `initialValue`).
// useSyncExternalStore hydrates with `initialValue` and switches to the saved
// value right after; on a client-side navigation it starts with the saved one.
export const useLocalStorage = (key, initialValue) => {
  const raw = useSyncExternalStore(
    subscribe,
    () => readRaw(key),
    () => null
  );
  const storedValue = useMemo(() => parse(raw, initialValue), [raw, initialValue]);

  const setValue = useCallback(
    value => {
      const next = JSON.stringify(value);
      try {
        window.localStorage.setItem(key, next);
        unsaved.delete(key);
      } catch (error) {
        logger.debug(error);
        unsaved.set(key, next);
      }
      listeners.forEach(listener => listener());
    },
    [key]
  );

  return [storedValue, setValue];
};
