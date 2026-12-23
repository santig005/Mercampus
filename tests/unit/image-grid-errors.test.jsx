// @vitest-environment jsdom
// T-210: a photo that could not be uploaded says so beside the photos.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import ImageGrid from '@/components/general/ImageGrid';
import en from '../../messages/en.json';
import es from '../../messages/es.json';

const { compress } = vi.hoisted(() => ({ compress: vi.fn() }));
vi.mock('@/lib/compressImageForUpload', () => ({ compressImageForUpload: compress }));
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn(), debug: vi.fn() } }));

let answers;
beforeEach(() => {
  answers = [];
  compress.mockImplementation(async file => file);
  vi.stubGlobal('alert', vi.fn());
  vi.stubGlobal(
    'fetch',
    vi.fn(() => new Promise((resolve, reject) => answers.push({ resolve, reject })))
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const show = (locale = 'es', props) =>
  render(
    <NextIntlClientProvider locale={locale} messages={{ es, en }[locale]}>
      <ImageGrid
        initialImages={['/a.png']}
        onUpdateImages={() => {}}
        nameFolder='products'
        title='Fotos'
        maxImages={3}
        {...props}
      />
    </NextIntlClientProvider>
  );
const pick = () =>
  act(async () =>
    fireEvent.change(document.querySelector('input[type=file]'), {
      target: { files: [new File(['x'], 'x.png', { type: 'image/png' })] },
    })
  );
const remove = () => act(async () => fireEvent.click(document.querySelector('[data-remove-photo] button')));
const answer = response => act(async () => answers.at(-1).resolve(response));
const said = () => screen.queryAllByRole('alert').map(node => node.textContent);

const FAILURES = {
  uploadFailed: async () => {
    await pick();
    await answer(new Response('{}', { status: 500 }));
  },
  tooLarge: async () => {
    compress.mockResolvedValueOnce(null);
    await pick();
  },
};

it.each(
  Object.keys(FAILURES).flatMap(key => [
    [key, 'es'],
    [key, 'en'],
  ])
)('%s is announced in place (%s), and leaves with the next try', async (key, locale) => {
  show(locale);
  await FAILURES[key]();
  expect(said()).toEqual([{ es, en }[locale].ImageGrid[key]]);
  expect(alert).not.toHaveBeenCalled();

  await pick();
  expect(said()).toEqual([]);
  await answer(Response.json({ url: '/b.png' }));
  expect(said()).toEqual([]);
});

it('removing a photo also clears the message of a failed upload', async () => {
  show();
  await FAILURES.uploadFailed();
  await remove();
  expect(said()).toEqual([]);
});

// T-217: the form that saves asks for the file to be deleted, not the grid.
it('removing a photo sends nothing, and tells the form which file it was', async () => {
  const onUpdateImages = vi.fn();
  const onRemoveImage = vi.fn();
  show('es', { onUpdateImages, onRemoveImage });
  await pick();
  await answer(Response.json({ url: '/b.png', fileId: 'file-b' }));
  fetch.mockClear();

  await remove();
  expect(onUpdateImages).toHaveBeenLastCalledWith(['/b.png']);
  expect(onRemoveImage).toHaveBeenLastCalledWith('/a.png', undefined);
  await remove();
  expect(onUpdateImages).toHaveBeenLastCalledWith([]);
  expect(onRemoveImage).toHaveBeenLastCalledWith('/b.png', 'file-b');
  expect(fetch).not.toHaveBeenCalled();
});
