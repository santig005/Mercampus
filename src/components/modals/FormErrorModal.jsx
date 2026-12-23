'use client';
import { useTranslations } from 'next-intl';
import { useEffect, useRef } from 'react';
import { FcHighPriority } from 'react-icons/fc';
import { IoClose } from 'react-icons/io5';

// T-134: shared by /antojos/product/add (T-119, T-127) and
// /antojos/sellers/register, so the two forms show one error dialog instead
// of drifting copies - the register page used to import the icons for this
// and never render it at all. Each caller picks its own translated strings;
// only the close button's name is written here.
//
// Markup, ids and classes are unchanged from product/add's original dialog
// (same `alert alert-error` token from T-127, which tracks the theme instead
// of a hardcoded colour) so its existing Playwright coverage still applies
// once it renders through here.
const FormErrorModal = ({ attentionLabel, message, fields = [], onClose }) => {
  const t = useTranslations('FormErrorModal');
  const dialogRef = useRef(null);
  const alertRef = useRef(null);
  const returnFocusTo = useRef(null);
  const isOpen = Boolean(message);

  // The submit button is disabled while the request runs, which drops its
  // focus, so the browser alone would give it back to nothing.
  useEffect(() => {
    if (isOpen) return;
    const remember = event => {
      returnFocusTo.current = event.target;
    };
    document.addEventListener('focusin', remember);
    return () => document.removeEventListener('focusin', remember);
  }, [isOpen]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (isOpen && !dialog.open) {
      dialog.showModal();
      alertRef.current.focus();
    }
    if (!isOpen && dialog.open) {
      dialog.close();
      returnFocusTo.current?.focus();
    }
  }, [isOpen]);

  return (
    <dialog
      ref={dialogRef}
      id='errors'
      aria-label={attentionLabel}
      // modal-open already dims the page: a second, native layer would double it.
      className={`modal backdrop:bg-transparent ${isOpen ? 'modal-open' : ''}`}
      onCancel={event => {
        event.preventDefault();
        onClose();
      }}
      // A browser may close it without asking; the form still has to know.
      onClose={() => isOpen && onClose()}
    >
      {/* daisyUI only fades a closed dialog: its button would still take a Tab stop. */}
      {isOpen && (
        <div className='modal-box p-3'>
          <div
            ref={alertRef}
            role='alert'
            tabIndex={-1}
            className='alert alert-error flex justify-start items-start gap-3 w-full text-left'
          >
            <div className=''>
              <FcHighPriority className='text-4xl' />
            </div>
            <div className='w-full'>
              <h3 className='font-bold text-lg flex justify-between'>
                {attentionLabel}
                <div>
                  <button
                    type='button'
                    aria-label={t('close')}
                    className='btn btn-ghost btn-circle btn-sm [--mc-fg:currentColor]'
                    onClick={onClose}
                  >
                    <IoClose className='text-2xl' />
                  </button>
                </div>
              </h3>
              <p className='py-2'>{message}</p>
              {fields.length > 0 && (
                <ul className='list-disc list-inside text-sm -mt-1 pb-1'>
                  {fields.map(({ field, message: fieldMessage }) => (
                    <li key={field}>
                      <span className='font-semibold'>{field}:</span> {fieldMessage}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </dialog>
  );
};

export default FormErrorModal;
