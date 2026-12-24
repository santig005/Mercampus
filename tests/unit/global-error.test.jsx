// T-223: the last-resort page says so when the database is what failed.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import GlobalError from '@/app/global-error';
import { DatabaseUnavailableError } from '@/lib/database-unavailable';

vi.mock('../../public/css/main.css', () => ({}));

const html = error => renderToStaticMarkup(<GlobalError error={error} />);

describe('global error page', () => {
  it('names a database that is down, and nothing of the reason', () => {
    const page = html(new DatabaseUnavailableError(new Error('querySrv ENOTFOUND secret-host')));
    expect(page).toContain('Mercampus no está disponible en este momento');
    expect(page).not.toContain('secret-host');
  });

  it.each([new Error('x'), Object.assign(new Error('x'), { digest: '123' }), undefined])(
    'anything else keeps the general message',
    error => expect(html(error)).toContain('Algo salió mal')
  );
});
