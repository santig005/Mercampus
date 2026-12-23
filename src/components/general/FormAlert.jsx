'use client';
import { useEffect, useRef } from 'react';

// T-198: why a form could not be saved, above the form, which stays on screen.
// These forms are longer than a phone screen and the save button is at the
// bottom, so it brings itself into view. `fields` must be a new array for each
// failure: that is what scrolls back here when the same error repeats.
export default function FormAlert({ message, fields }) {
  const ref = useRef(null);
  useEffect(() => {
    ref.current.scrollIntoView?.({ block: 'center' });
  }, [message, fields]);

  return (
    <div
      ref={ref}
      role='alert'
      className='alert alert-error mb-4 flex-col items-start text-left'
    >
      <span>{message}</span>
      {fields.length > 0 && (
        <ul className='list-disc list-inside text-sm'>
          {fields.map(({ field, message: fieldMessage }) => (
            <li key={field}>
              <span className='font-semibold'>{field}:</span> {fieldMessage}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
