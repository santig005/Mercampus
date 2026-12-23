/**
 * T-215: the bar at the bottom of a product or a store, on its page and in its
 * pop-up. One row, so it stays small on a phone on its side or at 200% zoom.
 *
 * It is the second row of the dialog's grid (CONTACT_DIALOG), not `fixed` over
 * the content: whatever its height, it cannot cover the end of the page.
 */
export default function ContactBar({ children }) {
  return (
    <div
      data-contact-bar
      // The last 10px of the phone's safe area are left to the home indicator.
      className='modal-width side:!max-w-4xl relative z-10 row-start-2 flex items-center gap-3 border-t border-base-300 bg-base-200 px-4 pt-3 pb-[max(0.75rem,calc(env(safe-area-inset-bottom)-0.625rem))] text-base-content shadow-[0_-4px_12px_rgb(0_0_0/0.08)] sm:px-6'
    >
      {children}
    </div>
  );
}

/** For the <dialog>: the content scrolls in the first row, the bar is the second. */
export const CONTACT_DIALOG = 'modal modal-top h-dvh grid-rows-[minmax(0,1fr)_auto]';
