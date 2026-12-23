'use client';
import { useLocale } from 'next-intl';
import { localizedHref } from '@/i18n/routing';

// T-200: the one link of a card in a list. It holds only the name, so that is
// what it is called, and its ::after covers the whole card (which must be
// `relative`), so a press anywhere counts and the focus ring goes around it.
// Not a next/link: that would prefetch the page of every card in the list.
export default function CardLink({ path, onOpen, children }) {
  const locale = useLocale();

  const handleClick = event => {
    // A new tab or window is the browser's business.
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    // Safari does not focus a link that is clicked, and the dialog gives the
    // focus back to whatever had it.
    event.currentTarget.focus({ preventScroll: true });
    onOpen();
  };

  return (
    <a
      href={localizedHref(path, locale)}
      onClick={handleClick}
      className="after:absolute after:inset-0 after:rounded-md after:content-[''] focus-visible:outline-none focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-base-content"
    >
      {children}
    </a>
  );
}
