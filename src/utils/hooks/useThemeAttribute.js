import { useSyncExternalStore } from 'react';

// `<html data-theme>` can change without React knowing: layout.jsx's anti-FOUC
// script sets it on load (it also accepts a `?theme=` query param) and
// ThemeToggle flips it.
const subscribe = onChange => {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });
  return () => observer.disconnect();
};

const readTheme = () => document.documentElement.getAttribute('data-theme') || 'light';

/** The theme on screen, or null on the server and while hydrating. */
export const useThemeAttribute = () => useSyncExternalStore(subscribe, readTheme, () => null);
