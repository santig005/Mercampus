import { TbChevronLeft } from 'react-icons/tb';

/** T-221: a pop-up whose product or store could not be loaded. */
export default function DetailError({ message, backLabel, onBack }) {
  return (
    <div className='modal-box modal-width flex flex-col gap-4 rounded-none p-4 text-base-content'>
      <button type='button' className='btn btn-circle' aria-label={backLabel} onClick={onBack}>
        <TbChevronLeft className='icon' />
      </button>
      <h2 className='pb-2 text-center text-lg font-medium text-pretty'>{message}</h2>
    </div>
  );
}
