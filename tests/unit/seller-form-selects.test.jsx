// @vitest-environment jsdom
// T-205: the selects of the product forms speak the page's language, are tied to
// their label, and say what is wrong with them.
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import en from '../../messages/en.json';
import es from '../../messages/es.json';
import AddProduct from '@/app/[locale]/antojos/product/add/page.jsx';
import EditProductForm from '@/components/products/edit/EditProductForm';
import { SellerProvider } from '@/context/SellerContext';

const { router } = vi.hoisted(() => ({ router: { push: () => {} } }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('@/lib/logger', () => ({ logger: { error: vi.fn() } }));

const MESSAGES = { es, en };
const PRODUCT = {
  _id: 'p1',
  name: 'Arepa',
  price: 8000,
  description: 'Rica',
  section: 'antojos',
  category: [],
  images: ['/a.png'],
  availability: true,
};
const FORMS = [
  ['add product', <AddProduct key='add' />, 'AddProductPage', 'submit'],
  ['edit product', <EditProductForm key='edit' product={PRODUCT} />, 'EditProductForm', 'saveButton'],
];

const show = (form, locale) =>
  render(
    <NextIntlClientProvider locale={locale} messages={MESSAGES[locale]}>
      <SellerProvider initialUser={{ role: 'seller' }} initialSeller={{ _id: 's1', approved: true }}>
        {form}
      </SellerProvider>
    </NextIntlClientProvider>
  );
// `hidden`: the form is behind the error dialog while that is open.
const select = name => screen.getByRole('combobox', { name, hidden: true });
const options = async input => {
  fireEvent.keyDown(input, { key: 'ArrowDown' });
  return screen.findAllByRole('option', { hidden: true });
};

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn());
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe.each(FORMS)('%s', (_, form, namespace, submit) => {
  describe.each(['es', 'en'])('%s', locale => {
    const t = MESSAGES[locale][namespace];
    const { category: missing } = MESSAGES[locale].FormErrors;
    const save = () => fireEvent.click(screen.getByRole('button', { name: t[submit] }));
    const describedError = () =>
      document.getElementById(select(t.categoryLabel).getAttribute('aria-errormessage'))
        ?.textContent;

    it('labels both selects and asks for a category in this language', async () => {
      const { container } = show(form, locale);
      expect(select(t.sectionLabel)).toBeTruthy();
      expect(screen.getByLabelText(t.categoryLabel)).toBe(select(t.categoryLabel));
      expect(select(t.categoryLabel).getAttribute('aria-required')).toBe('true');
      expect(screen.getByText(t.categoryPlaceholder)).toBeTruthy();
      expect(container.textContent).not.toContain('Select...');

      await options(select(t.categoryLabel));
      fireEvent.change(select(t.categoryLabel), { target: { value: 'zzz' } });
      expect(screen.getByText(t.categoryNoOptions)).toBeTruthy();
    });

    it('a missing category is said on the select itself, until one is chosen', async () => {
      show(form, locale);
      expect(select(t.categoryLabel).getAttribute('aria-invalid')).not.toBe('true');
      save();
      expect(select(t.categoryLabel).getAttribute('aria-invalid')).toBe('true');
      expect(describedError()).toBe(missing);

      fireEvent.click((await options(select(t.categoryLabel)))[0]);
      expect(select(t.categoryLabel).getAttribute('aria-invalid')).not.toBe('true');
      expect(describedError()).toBeUndefined();
    });
  });

  it('a category the API rejects is said there too', async () => {
    const t = es[namespace];
    fetch.mockImplementation(async () =>
      new Response(
        JSON.stringify({
          message: 'Datos inválidos',
          fields: [{ field: 'category.0', message: 'Categoría no válida' }],
        }),
        { status: 400, headers: { 'content-type': 'application/json' } }
      )
    );
    const filled = { ...PRODUCT, category: ['Dulces'] };
    show(namespace === 'EditProductForm' ? <EditProductForm product={filled} /> : form, 'es');
    if (namespace === 'AddProductPage') {
      for (const name of ['name', 'price', 'description']) {
        fireEvent.change(document.querySelector(`[name=${name}]`), { target: { value: '7000' } });
      }
      fireEvent.click((await options(select(t.categoryLabel)))[0]);
      fetch.mockImplementationOnce(async () => new Response(JSON.stringify({ url: '/a.png' })));
      await act(async () =>
        fireEvent.change(document.querySelector('input[type=file]'), {
          target: { files: [new File(['x'], 'a.png', { type: 'image/png' })] },
        })
      );
      await waitFor(() => expect(document.querySelector('img[src="/a.png"]')).toBeTruthy());
    }
    fireEvent.click(screen.getByRole('button', { name: t[submit] }));
    await waitFor(() =>
      expect(select(t.categoryLabel).getAttribute('aria-invalid')).toBe('true')
    );
    expect(
      document.getElementById(select(t.categoryLabel).getAttribute('aria-errormessage')).textContent
    ).toBe('Categoría no válida');
  });
});
