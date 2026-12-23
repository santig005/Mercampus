import { TbChevronLeft } from 'react-icons/tb';

/**
 * T-215: a product or a store, on its page and in its pop-up: the photo, the
 * details that slide over it, and the button to leave. What scrolls is this box.
 *
 * With `side` (tailwind.config.js) the photo stays beside the details: on a
 * laptop, and where the screen is too short to have it above them.
 */
export default function DetailView({ photo, backLabel, onBack, children }) {
  return (
    // dark:bg-base-100: `bg-primary` is a fixed near-white (public/css/main.css).
    <div className='modal-box modal-width relative h-full max-h-none rounded-none bg-primary p-0 dark:bg-base-100 side:grid side:!max-w-4xl side:grid-cols-[5fr_6fr]'>
      <div className='sticky top-0 self-start'>
        <button
          type='button'
          className='btn btn-circle absolute left-2 top-2 z-10'
          aria-label={backLabel}
          onClick={onBack}
        >
          <TbChevronLeft className='icon' />
        </button>
        {/* 5rem: the contact bar, so a tall photo ends above it. */}
        <div className='h-80 max-h-[50dvh] md:h-[26rem] side:!h-auto side:aspect-square side:!max-h-[calc(100dvh-5rem)] side:w-full'>
          {photo}
        </div>
      </div>
      <div className='relative -mt-8 flex min-w-0 flex-col gap-2 rounded-t-3xl bg-primary pb-6 pt-6 dark:bg-base-100 side:mt-0 side:rounded-none'>
        {children}
      </div>
    </div>
  );
}
