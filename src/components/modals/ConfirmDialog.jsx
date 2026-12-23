'use client';
import { useEffect, useId, useRef } from 'react';

// T-198: asks before something that cannot be undone. Mount it to ask, unmount
// it in `onClose`, which runs after any answer. showModal() keeps Tab inside,
// closes on Escape and hides the page behind from a screen reader.
export default function ConfirmDialog({
  title,
  body,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onClose,
}) {
  const dialogRef = useRef(null);
  const cancelRef = useRef(null);
  const id = useId();

  useEffect(() => {
    dialogRef.current.showModal();
    // An Enter pressed without reading must not confirm.
    cancelRef.current.focus();
  }, []);

  const close = () => dialogRef.current.close();

  return (
    <dialog
      ref={dialogRef}
      className='modal'
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-body`}
      onClose={onClose}
    >
      <div className='modal-box text-base-content'>
        <h3 id={`${id}-title`} className='text-lg font-bold break-words'>
          {title}
        </h3>
        <p id={`${id}-body`} className='py-4'>
          {body}
        </p>
        <div className='flex flex-wrap justify-end gap-3'>
          <button
            ref={cancelRef}
            type='button'
            className='btn btn-secondary'
            onClick={close}
          >
            {cancelLabel}
          </button>
          <button
            type='button'
            className='btn btn-danger'
            onClick={() => {
              close();
              onConfirm();
            }}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}
