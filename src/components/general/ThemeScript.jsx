'use client';

import { useLayoutEffect, useRef } from 'react';
import { useServerInsertedHTML } from 'next/navigation';

// Sent to the browser as text, so it cannot use anything from outside itself.
// T-73: `?theme=` (one load, never saved; scripts/lighthouse-dark.mjs uses it),
// then the visitor's saved choice, then their OS setting. T-179: it always sets
// data-theme, or daisyUI and the `dark:` classes disagree. localStorage has its
// own try because reading it can throw, and the OS check must still run.
function applyTheme() {
  const known = value => value === 'dark' || value === 'light';
  let theme = new URLSearchParams(location.search).get('theme');
  if (!known(theme)) {
    try {
      theme = localStorage.getItem('theme');
    } catch {}
  }
  if (!known(theme)) {
    theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  document.documentElement.setAttribute('data-theme', theme);
}

/**
 * Applies the theme before the first paint.
 *
 * T-213: inserted, and not rendered as an element of the layout, because of the
 * 404 page. When a page calls notFound(), Next drops the HTML it was rendering
 * and sends an empty document for the browser to fill in, and a <script> that
 * React creates in the browser never runs. What is inserted is in that empty
 * document too.
 */
export default function ThemeScript() {
  const inserted = useRef(false);
  useServerInsertedHTML(() => {
    // Next asks again for every piece of the page it streams.
    if (inserted.current) return null;
    inserted.current = true;
    return (
      <>
        {/* That document has no stylesheet either: this keeps it from being white. */}
        <style>{'[data-theme=dark]{color-scheme:dark}'}</style>
        <script dangerouslySetInnerHTML={{ __html: `(${applyTheme})()` }} />
      </>
    );
  });

  // Filling it in, React also clears the attributes of <html>.
  useLayoutEffect(() => {
    if (!document.documentElement.hasAttribute('data-theme')) applyTheme();
  }, []);

  return null;
}
