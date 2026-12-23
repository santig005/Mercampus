// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import ImageGrid from '@/components/general/ImageGrid';
import messages from '../../messages/es.json';

vi.mock('@/lib/compressImageForUpload', () => ({ compressImageForUpload: async file => file }));

const show = props =>
  render(
    <NextIntlClientProvider locale='es' messages={messages}>
      <input aria-label='otro campo' />
      <ImageGrid
        initialImages={[]}
        onUpdateImages={() => {}}
        nameFolder='products'
        title='Imágenes'
        maxImages={3}
        {...props}
      />
    </NextIntlClientProvider>
  );

const addInput = () => screen.getByLabelText('Agregar foto');
const pickPhoto = input =>
  fireEvent.change(input, {
    target: { files: [new File(['x'], 'x.png', { type: 'image/png' })] },
  });

let finishRequest;
beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(
      () =>
        new Promise(resolve => {
          finishRequest = (ok = true) =>
            resolve({ ok, status: ok ? 200 : 500, json: async () => ({ url: '/new.png' }) });
        })
    )
  );
  vi.stubGlobal('alert', vi.fn());
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('photos with the keyboard (T-201, R9)', () => {
  it('the file input has a name and is not display:none', () => {
    show();
    expect(addInput().type).toBe('file');
    expect(addInput().className).toContain('sr-only');
    expect(addInput().classList.contains('hidden')).toBe(false);
  });

  it('each remove button names its photo', () => {
    show({ initialImages: ['/a.png', '/b.png'] });
    expect(screen.getByRole('button', { name: 'Quitar imagen 1' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Quitar imagen 2' })).toBeTruthy();
  });

  it('keeps focus while uploading, and ignores a second photo meanwhile', async () => {
    show();
    const input = addInput();
    input.focus();
    pickPhoto(input);
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    expect(document.activeElement).toBe(input);
    pickPhoto(input);

    finishRequest();
    await screen.findByRole('button', { name: 'Quitar imagen 1' });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(addInput());
  });

  it('moves focus to the new photo when there is no room for more', async () => {
    show({ maxImages: 1 });
    addInput().focus();
    pickPhoto(addInput());
    await waitFor(() => expect(fetch).toHaveBeenCalled());
    finishRequest();
    const remove = await screen.findByRole('button', { name: 'Quitar imagen 1' });
    await waitFor(() => expect(document.activeElement).toBe(remove));
  });

  it('moves focus to "add" after removing a photo', async () => {
    show({ initialImages: ['/a.png'], maxImages: 1 });
    const remove = screen.getByRole('button', { name: 'Quitar imagen 1' });
    remove.focus();
    fireEvent.click(remove);
    finishRequest();
    await waitFor(() => expect(document.activeElement).toBe(addInput()));
  });

  it('gives focus back to the remove button when removing fails', async () => {
    show({ initialImages: ['/a.png', '/b.png'] });
    const remove = screen.getByRole('button', { name: 'Quitar imagen 2' });
    remove.focus();
    fireEvent.click(remove);
    remove.blur(); // the browser drops focus from a button that gets disabled
    finishRequest(false);
    await waitFor(() => expect(alert).toHaveBeenCalled());
    await waitFor(() => expect(document.activeElement).toBe(remove));
  });

  it('does not take focus from another field the seller moved to', async () => {
    show({ maxImages: 1 });
    pickPhoto(addInput());
    screen.getByLabelText('otro campo').focus();
    await waitFor(() => expect(fetch).toHaveBeenCalled());
    finishRequest();
    await screen.findByRole('button', { name: 'Quitar imagen 1' });
    expect(document.activeElement).toBe(screen.getByLabelText('otro campo'));
  });
});
