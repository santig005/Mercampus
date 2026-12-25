'use client';

import { useEffect } from 'react';

import ThemeScript from '@/components/general/ThemeScript';
import { DATABASE_UNAVAILABLE } from '@/lib/database-unavailable';
import { getErrorReporter } from '@/lib/error-reporter';

import '../../public/css/main.css';

// T-60: this replaces the ENTIRE document (html/body included) when an
// error escapes the root layout, so it can't rely on anything that layout
// normally provides - no ClerkProvider, no next-intl - and re-imports the
// global stylesheet directly for the same reason. Spanish, like the rest of
// the product copy a student sees (CLAUDE.md); this one screen isn't worth
// wiring into next-intl given how rarely it should ever render.
export default function GlobalError({ error }) {
  useEffect(() => {
    getErrorReporter()?.captureException(error);
  }, [error]);

  // T-223: nothing they did, and waiting fixes it.
  const databaseDown = error?.digest === DATABASE_UNAVAILABLE;

  return (
    <html lang='es' suppressHydrationWarning>
      <body className='bg-base-100 text-base-content'>
        <ThemeScript />
        <main className='min-h-screen flex items-center justify-center px-6'>
          <div className='flex flex-col items-center gap-4 text-center max-w-md'>
            <p className='text-5xl font-bold text-primary'>Ups</p>
            <h1 className='text-2xl font-bold'>
              {databaseDown ? 'Mercampus no está disponible en este momento' : 'Algo salió mal'}
            </h1>
            <p className='text-base-content/70'>
              {databaseDown
                ? 'Es un problema nuestro, no de tu conexión ni de tu cuenta. Espera un par de minutos y recarga la página.'
                : 'Hubo un error inesperado. Intenta recargar la página; si sigue pasando, ya quedó registrado para revisarlo.'}
            </p>
            <button
              type='button'
              onClick={() => window.location.reload()}
              className='btn btn-primary mt-2'
            >
              Recargar
            </button>
          </div>
        </main>
      </body>
    </html>
  );
}
