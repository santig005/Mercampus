import { useEffect, useRef } from 'react';
import { useTranslations } from 'next-intl';

import { drawGarment } from '@/components/game/drawGame';
import { GARMENTS } from '@/lib/squirrel-game/wardrobe';

function Picture({ kind, stage, isKnown }) {
  const ref = useRef(null);
  useEffect(() => {
    const context = ref.current.getContext('2d');
    context.clearRect(0, 0, 72, 72);
    drawGarment(context, stage ?? null, kind, 36, 36, 72);
  }, [kind, stage]);
  return (
    <canvas
      ref={ref}
      width={72}
      height={72}
      aria-hidden='true'
      // Only its shadow, until the squirrel finds it.
      className={`size-full ${isKnown ? '' : 'opacity-25 brightness-0 dark:invert'}`}
    />
  );
}

/** The clothes it has found, to put on and take off, and those still to find. */
export default function Wardrobe({ wardrobe, stage, onChange }) {
  const t = useTranslations('SquirrelGame');
  const { owned, on } = wardrobe;
  return (
    <div className='mt-3'>
      <p className='text-xs text-secondary'>
        {t('wardrobe', { owned: owned.length, all: GARMENTS.length })}
      </p>
      <ul className='mt-1 grid grid-cols-7 gap-1'>
        {GARMENTS.map(kind => {
          const isKnown = owned.includes(kind);
          return (
            <li key={kind} className='aspect-square'>
              {isKnown ? (
                <button
                  type='button'
                  aria-label={t(`garments.${kind}`)}
                  title={t(`garments.${kind}`)}
                  aria-pressed={on.includes(kind)}
                  onClick={() => onChange(kind)}
                  className='size-full rounded-lg border-2 border-transparent bg-[#efe8dc] p-0.5 opacity-60 aria-pressed:border-[#ff7622] aria-pressed:opacity-100'
                >
                  <Picture kind={kind} stage={stage} isKnown />
                </button>
              ) : (
                <span className='block size-full rounded-lg border-2 border-dashed border-base-300 p-0.5'>
                  <Picture kind={kind} stage={stage} isKnown={false} />
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
