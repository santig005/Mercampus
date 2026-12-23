// @vitest-environment jsdom
// T-217: what react-select says to a screen reader is in the page's language.
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, describe, expect, it, vi } from 'vitest';

import AddProduct from '@/app/[locale]/antojos/product/add/page.jsx';
import EditProductForm from '@/components/products/edit/EditProductForm';
import { SellerProvider } from '@/context/SellerContext';
import en from '../../messages/en.json';
import es from '../../messages/es.json';

const { router } = vi.hoisted(() => ({ router: { push: () => {} } }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));

const MESSAGES = { es, en };
const PRODUCT = {
  _id: 'p1',
  name: 'Arepa',
  price: 8000,
  description: 'Rica',
  section: 'antojos',
  category: ['Dulces', 'Snacks'],
  images: ['/a.png'],
  availability: true,
};
const FORMS = {
  AddProductPage: <AddProduct />,
  EditProductForm: <EditProductForm product={PRODUCT} />,
};
const show = async (namespace, locale) => {
  await act(async () =>
    render(
      <NextIntlClientProvider locale={locale} messages={MESSAGES[locale]}>
        <SellerProvider initialUser={{}} initialSeller={{ _id: 's1', approved: true }}>
          {FORMS[namespace]}
        </SellerProvider>
      </NextIntlClientProvider>
    )
  );
  return screen.getByRole('combobox', { name: MESSAGES[locale][namespace].categoryLabel });
};
afterEach(cleanup);

// Whatever is in the live regions now, plus the names of the remove buttons.
const heard = () =>
  [
    ...[...document.querySelectorAll('#aria-selection, #aria-focused, #aria-results, #aria-guidance')].map(
      node => node.textContent
    ),
    ...[...document.querySelectorAll('[aria-label]')].map(node => node.getAttribute('aria-label')),
  ].join(' | ');
const press = (input, key) => fireEvent.keyDown(input, { key });

const FOREIGN = {
  es: /\b(option|select|selected|focused|press|menu|results?|available|value|remove|search|use|of)\b|undefined/i,
  en: /[áéíóúñ]|\b(opci|elegi|flecha|quitar|resultado|usa)|undefined/i,
};

describe.each(Object.keys(FORMS))('%s', namespace => {
  it.each(['es', 'en'])('every step of choosing speaks %s', async locale => {
    const input = await show(namespace, locale);
    const steps = {};
    const note = name => (steps[name] = heard());

    act(() => input.focus());
    note('focus');
    press(input, 'ArrowDown');
    note('open');
    press(input, 'Enter');
    note('chosen');
    // jsdom drops the focus here; a browser does not.
    act(() => input.focus());
    fireEvent.change(input, { target: { value: 'zzz' } });
    note('filtered');
    fireEvent.change(input, { target: { value: '' } });
    press(input, 'Escape');
    press(input, 'ArrowLeft');
    note('on a chosen value');
    press(input, 'Backspace');
    note('removed');

    for (const [step, words] of Object.entries(steps)) {
      expect(words, step).toMatch(/\p{L}{4}/u);
      expect(words, step).not.toMatch(FOREIGN[locale]);
    }
    expect(steps.filtered).toContain('zzz');
  });
});

it('says which options were chosen, how many are left, and names what it removes', async () => {
  const input = await show('EditProductForm', 'es');
  act(() => input.focus());
  expect(heard()).toContain('Dulces, Snacks');
  expect(screen.getByRole('button', { name: 'Quitar Dulces' })).toBeTruthy();

  press(input, 'ArrowDown');
  const count = (await screen.findAllByRole('option')).length;
  expect(heard()).toContain(`${count} opciones`);
});
