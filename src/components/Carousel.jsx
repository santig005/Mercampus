/* eslint-disable @next/next/no-img-element */
'use client';

import CarouselModal from '@/components/CarouselModal';
import { useTranslations } from 'next-intl';
import React, { useEffect, useRef, useState } from 'react';

// It fills its container. `key` it by item: that is what takes it back to the
// first photo.
export default function Carousel({ images, _id: id, name }) {
  const t = useTranslations('Carousel');
  const [currentIndex, setCurrentIndex] = useState(0);

  const carouselRef = useRef(null);
  const enlargedRef = useRef(null);

  const updateCurrentIndex = () => {
    const scrollLeft = carouselRef.current.scrollLeft;
    const width = carouselRef.current.offsetWidth;
    const index = Math.round(scrollLeft / width);
    setCurrentIndex(index);
  };

  useEffect(() => {
    const carouselElement = carouselRef.current;
    if (!carouselElement) return;

    carouselElement.addEventListener('scroll', updateCurrentIndex);

    return () => {
      carouselElement.removeEventListener('scroll', updateCurrentIndex);
    };
  }, []);

  const goTo = index => {
    const carousel = carouselRef.current;
    carousel.scrollTo({ left: index * carousel.offsetWidth, behavior: 'smooth' });
  };

  return (
    <div className='relative w-full h-full'>
      {/* Indicators */}
      {images.length > 1 && (
        <div className='absolute bottom-14 side:bottom-4 left-1/2 transform -translate-x-1/2 flex gap-2 z-10 bg-base-100 p-1 rounded-badge'>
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

      {/* Carousel Container */}
      <div
        ref={carouselRef}
        className='carousel w-full h-full overflow-x-scroll snap-x snap-mandatory scroll-smooth relative'
      >
        <div className='flex w-full h-full'>
          {images.map((image, index) => (
            // The ring is inside the photo, clear of the sheet that covers its
            // last 32px, and in two colours so it shows on any picture.
            <button
              key={id + index}
              type='button'
              aria-label={t('enlarge', { index: index + 1 })}
              // The others are out of view, and the dots go to them.
              tabIndex={index === currentIndex ? 0 : -1}
              className="carousel-item relative w-full flex-shrink-0 h-full snap-center focus-visible:outline-none focus-visible:after:absolute focus-visible:after:inset-x-1.5 focus-visible:after:top-1.5 focus-visible:after:bottom-10 side:focus-visible:after:bottom-1.5 focus-visible:after:rounded-md focus-visible:after:content-[''] focus-visible:after:outline focus-visible:after:outline-2 focus-visible:after:outline-base-content focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-base-100"
              onClick={() => enlargedRef.current.showModal()}
            >
              <img src={image} className='w-full h-full object-cover' alt='' />
            </button>
          ))}
        </div>
      </div>

      {/* Modal Secundario */}
      <CarouselModal
        key={id}
        ref={enlargedRef}
        images={images}
        initialIndex={currentIndex}
        id={id}
        name={name}
      />
    </div>
  );
}
