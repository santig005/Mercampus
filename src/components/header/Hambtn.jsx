'use client';
import { useTranslations } from 'next-intl';
import React, { useEffect, useRef, useState } from 'react';

// The layouts' hidden checkbox (#my-dibujador) is what daisyUI's drawer reads,
// so it holds the state. This button is its only keyboard control: it follows
// the checkbox's change event, however the menu was opened or closed.
export default function Hambtn() {
  const t = useTranslations('Navbar');
  const buttonRef = useRef(null);
  const withKeyboard = useRef(false);
  const [isOpen, setIsOpen] = useState(false);

  // Names matter: Tailwind reads this file, and a negated `toggle` or `menu` would
  // generate !important copies of daisyUI's classes and break the build.
  useEffect(() => {
    const drawerBox = document.getElementById('my-dibujador');
    const drawerPanel = document.getElementById('sidebar-menu');
    if (!drawerBox || !drawerPanel) return;

    const handleChange = () => {
      setIsOpen(drawerBox.checked);
      // With the mouse, the panel: a focused link is painted grey, which would
      // hide the highlight of the current page.
      const inMenu = drawerPanel.querySelector(withKeyboard.current ? 'a[href]' : 'ul');
      const target = drawerBox.checked ? inMenu : buttonRef.current;
      // The menu is still sliding in: scrolling to the link would shift it.
      target?.focus({ preventScroll: true });
    };
    const handleKeyDown = event => {
      if (event.key === 'Escape' && drawerBox.checked) drawerBox.click();
    };
    // Tab went on to the page, which the menu covers.
    const handleFocusOut = ({ relatedTarget }) => {
      if (!drawerBox.checked || !relatedTarget) return;
      if (drawerPanel.contains(relatedTarget) || relatedTarget === buttonRef.current) return;
      drawerBox.checked = false;
      setIsOpen(false);
    };

    // The browser can restore a checked box on reload.
    setIsOpen(drawerBox.checked);
    drawerBox.addEventListener('change', handleChange);
    document.addEventListener('keydown', handleKeyDown);
    drawerPanel.addEventListener('focusout', handleFocusOut);
    return () => {
      drawerBox.removeEventListener('change', handleChange);
      document.removeEventListener('keydown', handleKeyDown);
      drawerPanel.removeEventListener('focusout', handleFocusOut);
    };
  }, []);

  return (
    <div className='z-50'>
      <button
        ref={buttonRef}
        type='button'
        className='btn btn-circle appearance-none bg-base-200 text-base-content'
        aria-label={t('menu')}
        aria-expanded={isOpen}
        aria-controls='sidebar-menu'
        onClick={event => {
          // detail is 0 when the click comes from Enter or Space.
          withKeyboard.current = event.detail === 0;
          document.getElementById('my-dibujador')?.click();
        }}
      >
        <svg
          aria-hidden='true'
          className='fill-current icon'
          xmlns='http://www.w3.org/2000/svg'
          viewBox='0 0 512 512'
        >
          <path d='M64,384H448V341.33H64Zm0-106.67H448V234.67H64ZM64,128v42.67H448V128Z' />
        </svg>
      </button>
    </div>
  );
}
