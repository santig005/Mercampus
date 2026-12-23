/* eslint-disable @next/next/no-img-element */
'use client';
import { useTranslations } from 'next-intl';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { MdCloseFullscreen } from 'react-icons/md';

export default function CarouselModal({ ref, images, initialIndex, id, name }) {
  const t = useTranslations('Carousel');
  const [currentIndex, setCurrentIndex] = useState(initialIndex); // Current index
  // The page's carousel moved: this one follows it.
  const [followedIndex, setFollowedIndex] = useState(initialIndex);
  if (followedIndex !== initialIndex) {
    setFollowedIndex(initialIndex);
    setCurrentIndex(initialIndex);
  }
  const carouselRef = useRef(null); // Ref to the carousel container

  // Update the current index on scroll
  const updateCurrentIndex = useCallback(() => {
    const scrollLeft = carouselRef.current.scrollLeft;
    const width = carouselRef.current.offsetWidth;
    const index = Math.round(scrollLeft / width);
    setCurrentIndex(index);
  }, []);

  // Scroll to the photo the page is showing
  useEffect(() => {
    if (carouselRef.current) {
      carouselRef.current.scrollTo({
        left: initialIndex * carouselRef.current.offsetWidth,
        behavior: 'smooth',
      });
    }
  }, [initialIndex]);

  // Listen for `scroll` on the carousel container
  useEffect(() => {
    const carouselElement = carouselRef.current;
    if (!carouselElement) return;

    carouselElement.addEventListener('scroll', updateCurrentIndex);

    return () => {
      carouselElement.removeEventListener('scroll', updateCurrentIndex);
    };
  }, [updateCurrentIndex]);

  const goTo = index => {
    const carousel = carouselRef.current;
    carousel.scrollTo({ left: index * carousel.offsetWidth, behavior: 'smooth' });
  };

  return (
    // invisible: daisyUI only fades a closed dialog, and its buttons would still
    // take Tab stops. `.modal[open]` shows it again, at once so it can take focus.
    // Only the property: Tailwind's `transition-*` also changes daisyUI's timing.
    <dialog className='modal invisible open:[transition-property:opacity,transform] backdrop-blur-md p-4' ref={ref}>
      <div className='modal-box p-0 rounded-md h-auto !bg-transparent modal-width'>
        {/* Cerrar el modal */}
        <button
          type='button'
          aria-label={t('close')}
          onClick={() => ref.current.close()}
          className='absolute top-4 right-4 text-white text-2xl z-20 bg-base-100 rounded-full p-1'
        >
          <MdCloseFullscreen className='text-base-content' />
        </button>
        {/* Indicadores */}
        {images.length > 1 && (
          <div className='absolute bottom-6 left-1/2 transform -translate-x-1/2 flex gap-2 z-10 bg-base-100 p-1 rounded-badge'>
            {images.map((_, index) => (
              <button
                key={id + '-indicator-' + index}
                type='button'
                aria-label={t('goTo', { index: index + 1 })}
                aria-current={index === currentIndex ? 'true' : undefined}
                onClick={() => goTo(index)}
                className={`w-3 h-3 rounded-full ${
                  index === currentIndex ? 'bg-primary-orange' : 'bg-gray-400'
                }`}
              ></button>
            ))}
          </div>
        )}

        {/* Contenedor del carrusel */}
        <div
          ref={carouselRef}
          className='carousel w-full overflow-x-scroll snap-x snap-mandatory scroll-smooth flex max-h-[calc(100dvh-40px)]'
        >
          {images.map((image, index) => (
            <div
              key={id + index}
              className='carousel-item w-full h-auto flex-shrink-0 snap-center'
            >
              <img
                src={image}
                className='w-full h-full object-center object-cover'
                alt={
                  name
                    ? t('photoOf', { index: index + 1, name })
                    : t('photo', { index: index + 1 })
                }
              />
            </div>
          ))}
        </div>
      </div>

      {/* Fondo para cerrar el modal */}
      <form method='dialog' className='modal-backdrop'>
        <button>{t('closeBackdrop')}</button>
      </form>
    </dialog>
  );
}
