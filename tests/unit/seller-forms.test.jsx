// @vitest-environment jsdom
// T-198: the seller's four forms never lose or misreport what was typed.
// Real copy, real InputFields and real ImageGrid; only the network, Clerk's
// context and the router are stand-ins.
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import en from '../../messages/en.json';
import es from '../../messages/es.json';
import AddProduct from '@/app/[locale]/antojos/product/add/page.jsx';
import RegisterSeller from '@/app/[locale]/antojos/sellers/register/page.jsx';
import PqrsForm from '@/app/antojos/pqrs/page.jsx';
import InputFields from '@/components/auth/register/InputFields';
import EditProductForm from '@/components/products/edit/EditProductForm';
import EditSellerForm from '@/components/seller/EditSellerForm';
import { SellerProvider, useSeller } from '@/context/SellerContext';

const { router } = vi.hoisted(() => ({ router: { push: vi.fn() } }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('@/lib/compressImageForUpload', () => ({
  compressImageForUpload: async file => file,
}));

const MESSAGES = { es, en };
const PHOTO = 'https://ik.imagekit.io/test/photo.jpg';
const PRODUCT = {
  _id: 'p1',
  name: 'Arepa',
  price: 8000,
  description: 'Rica',
  section: 'antojos',
  category: ['Dulces'],
  images: ['https://ik.imagekit.io/test/old.jpg'],
  availability: true,
};
const SELLER = {
  _id: 's1',
  approved: true,
  availability: true,
  businessName: 'Arepas',
  slogan: 'Ricas',
  description: '"Las de siempre"',
  university: 'Universidad EAFIT',
  phoneNumber: 3001234567,
};

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

// The upload waits for `finishUpload`; `answer` replies to everything else.
let finishUpload;
let answer;
const writes = () =>
  fetch.mock.calls
    .filter(([url]) => url !== '/api/images')
    .map(([url, { method, body }]) => ({ url, method, body: body && JSON.parse(body) }));

let shared;
const Shared = () => {
  shared = useSeller().seller;
  return null;
};

const show = (form, { locale = 'es', seller = SELLER } = {}) =>
  render(
    <NextIntlClientProvider locale={locale} messages={MESSAGES[locale]}>
      <SellerProvider initialUser={{ role: 'seller' }} initialSeller={seller}>
        {form}
        <Shared />
      </SellerProvider>
    </NextIntlClientProvider>
  );

const field = name => document.querySelector(`input[name="${name}"], textarea[name="${name}"]`);
const type = (name, value) => fireEvent.change(field(name), { target: { value } });
const save = label => fireEvent.click(screen.getByRole('button', { name: label }));
const pickPhoto = () =>
  fireEvent.change(document.querySelector('input[type=file]'), {
    target: { files: [new File(['x'], 'photo.jpg', { type: 'image/jpeg' })] },
  });
const uploaded = () => act(async () => finishUpload());

beforeEach(() => {
  finishUpload = undefined;
  answer = async () => json({});
  vi.stubGlobal(
    'fetch',
    vi.fn((url, options) =>
      url === '/api/images'
        ? new Promise(resolve => {
            finishUpload = () => resolve(json({ url: PHOTO }));
          })
        : answer(url, options)
    )
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  router.push.mockReset();
});

const pickCategory = async name => {
  const input = document.querySelectorAll('input[role=combobox]')[1];
  fireEvent.keyDown(input, { key: 'ArrowDown' });
  fireEvent.click(await screen.findByRole('option', { name }));
};
const pickUniversity = name => {
  fireEvent.click(document.querySelector('form .relative.flex-grow > button'));
  fireEvent.click(screen.getByText(name));
};

describe('R1 · text typed while a photo uploads', () => {
  it('add product', async () => {
    show(<AddProduct />);
    await pickCategory('Dulces');
    pickPhoto();
    await waitFor(() => expect(finishUpload).toBeTruthy());
    type('name', 'Brownie');
    type('price', '7000');
    type('description', 'De chocolate');
    await uploaded();
    save('Subir Producto');

    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(writes()[0].body).toMatchObject({
      name: 'Brownie',
      price: '7000',
      description: 'De chocolate',
      images: [PHOTO],
    });
  });

  it('register', async () => {
    show(<RegisterSeller />, { seller: 'None' });
    pickPhoto();
    await waitFor(() => expect(finishUpload).toBeTruthy());
    type('businessName', 'Arepas Pepe');
    type('description', 'Ricas');
    type('phoneNumber', '3001234567');
    pickUniversity('Universidad EIA');
    await uploaded();
    save('Registrar Negocio');

    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(writes()[0].body).toMatchObject({
      businessName: 'Arepas Pepe',
      phoneNumber: '3001234567',
      university: 'Universidad EIA',
      logo: PHOTO,
    });
  });

  it('edit product', async () => {
    show(<EditProductForm product={PRODUCT} />);
    pickPhoto();
    await waitFor(() => expect(finishUpload).toBeTruthy());
    type('name', 'Arepa de choclo');
    type('price', '9000');
    await uploaded();
    save('Guardar Cambios');

    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(writes()[0].body).toMatchObject({
      name: 'Arepa de choclo',
      price: '9000',
      images: [...PRODUCT.images, PHOTO],
    });
  });

  it('edit profile, also when a switch is used meanwhile', async () => {
    show(<EditSellerForm checklist={null} />);
    pickPhoto();
    await waitFor(() => expect(finishUpload).toBeTruthy());
    type('businessName', 'Arepas Pepe');
    await act(async () => fireEvent.click(screen.getAllByRole('checkbox')[1]));
    type('slogan', 'Las mejores');
    await uploaded();
    save('Guardar Cambios');

    await waitFor(() => expect(writes()).toHaveLength(2));
    expect(writes()[1].body).toMatchObject({
      businessName: 'Arepas Pepe',
      slogan: 'Las mejores',
      paused: true,
      logo: PHOTO,
    });
  });
});

describe('R2 · phone and price are told apart by type and name', () => {
  it.each(['es', 'en'])('%s: a saved phone is shown and the profile can be saved', async locale => {
    show(<EditSellerForm checklist={null} />, { locale });
    expect(field('phoneNumber').value).toBe('(300) 123-4567');
    expect(field('phoneNumber').form.checkValidity()).toBe(true);
    save(MESSAGES[locale].EditSellerForm.saveButton);
    await waitFor(() => expect(writes()).toHaveLength(1));
  });

  it.each(['es', 'en'])('%s: the price reads as pesos', locale => {
    show(<AddProduct />, { locale });
    type('price', '7000');
    expect(field('price').value).toBe('$\u00a07.000');
    expect(field('price').inputMode).toBe('numeric');
  });

  it.each(['es', 'en'])('%s: only the Instagram field shows the @', locale => {
    show(<RegisterSeller />, { locale, seller: 'None' });
    expect(screen.getAllByText('@')).toHaveLength(1);
    expect(screen.getByText('@').parentElement.contains(field('instagramUser'))).toBe(true);
  });

  it('a label that mentions a price or a phone changes nothing', () => {
    render(<InputFields title='Precio, Teléfono, Instagram' type='text' name='x' value='abc' onChange={() => {}} />);
    expect(field('x').value).toBe('abc');
    expect(screen.queryByText('@')).toBeNull();
  });

  it('a phone deleted to the last digit is empty in the form too', async () => {
    show(<RegisterSeller />, { seller: 'None' });
    type('phoneNumber', '3');
    type('phoneNumber', '');
    expect(field('phoneNumber').value).toBe('');
  });
});

describe('R16 · a field shows the value it is given', () => {
  const Field = props => <InputFields title='T' name='x' onChange={() => {}} {...props} />;

  it.each([
    ['text', 'hola', 'hola'],
    ['textarea', 'hola', 'hola'],
    ['tel', '3001234567', '(300) 123-4567'],
  ])('%s', (kind, value, shown) => {
    const { rerender } = render(<Field type={kind} value='' />);
    rerender(<Field type={kind} value={value} />);
    expect(field('x').value).toBe(shown);
    rerender(<Field type={kind} value='' />);
    expect(field('x').value).toBe('');
  });

  it('PQRS is empty after sending, inside and out', async () => {
    render(<PqrsForm />);
    type('email', 'a@b.co');
    type('description', 'No carga');
    fireEvent.submit(field('email').form);
    await screen.findByText('Solicitud enviada correctamente.');
    expect(field('email').value).toBe('');
    expect(field('description').value).toBe('');
  });

  it('a stored description is decoded, a typed one is left as typed', () => {
    show(<EditSellerForm checklist={null} />);
    expect(field('description').value).toBe('Las de siempre');
    // Both are valid JSON: decoding them would eat the space and the quotes.
    for (const text of ['12 ', '"Las mejores"']) {
      type('description', text);
      expect(field('description').value).toBe(text);
    }
  });
});
