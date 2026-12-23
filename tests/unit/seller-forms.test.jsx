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
// The store's status reads it on its own; these tests are about the forms.
vi.mock('@/services/scheduleService', () => ({ getSchedules: async () => ({ schedules: [] }) }));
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
    await act(async () => fireEvent.click(screen.getAllByRole('checkbox')[0]));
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

describe('R5 · a failed profile write', () => {
  const failing = async () => json({ error: 'x' }, 500);

  it.each(['es', 'en'])('%s: a failed save keeps the form, its values, and says so', async locale => {
    const copy = MESSAGES[locale].EditSellerForm;
    answer = failing;
    show(<EditSellerForm checklist={null} />, { locale });
    type('businessName', 'Arepas Pepe');
    type('phoneNumber', '3009998877');
    save(copy.saveButton);

    expect((await screen.findByRole('alert')).textContent).toContain(copy.updateError);
    expect(field('businessName').value).toBe('Arepas Pepe');
    expect(field('phoneNumber').value).toBe('(300) 999-8877');
    expect(shared.businessName).toBe('Arepas');

    answer = async () => json({});
    save(copy.saveButton);
    await waitFor(() => expect(router.push).toHaveBeenCalled());
    expect(writes()[1].body.businessName).toBe('Arepas Pepe');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('a rejected save names the field by its label', async () => {
    answer = async () =>
      json({ message: 'Datos inválidos', fields: [{ field: 'slogan', message: 'Muy largo' }] }, 400);
    show(<EditSellerForm checklist={null} />);
    save('Guardar Cambios');
    expect((await screen.findByRole('alert')).textContent).toContain('Eslogan: Muy largo');
  });

  it('closing the store keeps what is typed, and a save does not send the opening (T-218)', async () => {
    const until = new Date(Date.now() + 3_600_000).toISOString();
    answer = async () => json({ seller: { ...SELLER, closedUntil: until, availabilityOverrideUntil: null } });
    show(<EditSellerForm checklist={null} />, {
      seller: { ...SELLER, availabilityOverrideUntil: until },
    });
    type('businessName', 'Arepas Pepe');
    await act(async () =>
      fireEvent.click(screen.getByRole('button', { name: es.StoreToday.close }))
    );
    expect(writes()[0].body).toEqual({ closedForToday: true });
    expect(shared.closedUntil).toBe(until);
    expect(shared.availabilityOverrideUntil).toBeNull();
    expect(field('businessName').value).toBe('Arepas Pepe');

    save('Guardar Cambios');
    await waitFor(() => expect(writes()).toHaveLength(2));
    expect(writes()[1].body.businessName).toBe('Arepas Pepe');
    expect(writes()[1].body).not.toHaveProperty('availabilityOverrideUntil');
  });
});

describe.each(['es', 'en'])('R3 · %s: what is missing is explained in the form', locale => {
  const copy = MESSAGES[locale];
  const errors = copy.FormErrors;
  const lines = root => [...root.querySelectorAll('li')].map(li => li.textContent);
  const modalLines = () => lines(document.querySelector('#errors.modal-open'));

  it('register: everything empty', async () => {
    show(<RegisterSeller />, { locale, seller: 'None' });
    const t = copy.SellerRegister;
    save(t.submit);
    expect(modalLines()).toEqual([
      `${t.businessNameLabel}: ${errors.businessName}`,
      `${t.descriptionLabel}: ${errors.description}`,
      `${t.universityLabel}: ${errors.university}`,
      `${t.phoneLabel}: ${errors.phoneNumber}`,
    ]);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('register: only the university is missing, and none is preselected', async () => {
    show(<RegisterSeller />, { locale, seller: 'None' });
    const t = copy.SellerRegister;
    expect(screen.getByText(t.universityPlaceholder)).toBeTruthy();
    type('businessName', 'Arepas');
    type('description', 'Ricas');
    type('phoneNumber', '3001234567');
    save(t.submit);
    expect(modalLines()).toEqual([`${t.universityLabel}: ${errors.university}`]);
    expect(fetch).not.toHaveBeenCalled();
    expect(field('businessName').value).toBe('Arepas');

    pickUniversity('Universidad EIA');
    save(t.submit);
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(writes()[0].body.university).toBe('Universidad EIA');
  });

  it('add product: everything empty', () => {
    show(<AddProduct />, { locale });
    const t = copy.AddProductPage;
    save(t.submit);
    expect(modalLines()).toEqual([
      `${t.nameLabel}: ${errors.name}`,
      `${t.categoryLabel}: ${errors.category}`,
      `${t.priceLabel}: ${errors.price}`,
      `${t.descriptionLabel}: ${errors.description}`,
      `${t.imagesTitle}: ${errors.images}`,
    ]);
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([
    ['name', 'nameLabel', { name: '  ' }],
    ['category', 'categoryLabel', { category: [] }],
    ['price', 'priceLabel', { price: '0' }],
    ['description', 'descriptionLabel', { description: '' }],
    ['images', 'imagesTitle', { images: [] }],
  ])('edit product: no %s', (key, label, change) => {
    show(<EditProductForm product={{ ...PRODUCT, ...change }} />, { locale });
    const t = copy.EditProductForm;
    save(t.saveButton);
    expect(lines(screen.getByRole('alert'))).toEqual([`${t[label]}: ${errors[key]}`]);
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe('R3 · an error from the API uses the labels on screen', () => {
  const rejected = async () =>
    json(
      {
        message: 'Datos inválidos',
        fields: [
          { field: 'images.0', message: 'Cada imagen debe ser una URL' },
          { field: 'images.1', message: 'Cada imagen debe ser una URL' },
        ],
      },
      400
    );

  it('edit product', async () => {
    answer = rejected;
    show(<EditProductForm product={PRODUCT} />);
    save('Guardar Cambios');
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Imágenes del Producto: Cada imagen debe ser una URL');
    expect(alert.textContent).not.toContain('images');
  });

  it('required fields are marked, without changing their accessible name', () => {
    show(<AddProduct />);
    expect(screen.getByText(es.FormErrors.requiredHint)).toBeTruthy();
    expect(screen.getAllByText('*')).toHaveLength(5);
    expect(screen.getByLabelText('Nombre', { exact: true })).toBe(field('name'));
  });
});

describe('R8 · deleting a product asks first', () => {
  // jsdom has no showModal(). The focus trap, Escape and the backdrop are the
  // browser's and were checked in one; here Escape is its `close` event.
  beforeEach(() => {
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true;
    };
    HTMLDialogElement.prototype.close = function () {
      this.open = false;
      this.dispatchEvent(new Event('close'));
    };
  });
  afterEach(() => {
    delete HTMLDialogElement.prototype.showModal;
    delete HTMLDialogElement.prototype.close;
  });

  const deleteButton = t => screen.getByRole('button', { name: t.deleteButton });

  it.each(['es', 'en'])('%s: names the saved product and starts on cancel', locale => {
    const t = MESSAGES[locale].EditProductForm;
    show(<EditProductForm product={PRODUCT} />, { locale });
    type('name', 'Otra cosa');
    fireEvent.click(deleteButton(t));
    const dialog = screen.getByRole('dialog');
    expect(dialog.open).toBe(true);
    expect(dialog.textContent).toContain('Arepa');
    expect(dialog.textContent).not.toContain('Otra cosa');
    expect(document.activeElement.textContent).toBe(t.deleteCancel);
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([
    ['cancel', () => fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))],
    ['Escape', () => act(() => screen.getByRole('dialog').close())],
  ])('%s sends nothing and returns to the button', (_, leave) => {
    show(<EditProductForm product={PRODUCT} />);
    fireEvent.click(deleteButton(es.EditProductForm));
    leave();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(deleteButton(es.EditProductForm));
    expect(fetch).not.toHaveBeenCalled();
  });

  it('confirming sends exactly one DELETE', async () => {
    show(<EditProductForm product={PRODUCT} />);
    fireEvent.click(deleteButton(es.EditProductForm));
    const confirm = screen.getByRole('button', { name: es.EditProductForm.deleteConfirm });
    fireEvent.click(confirm);
    fireEvent.click(confirm);
    await waitFor(() => expect(router.push).toHaveBeenCalled());
    expect(writes()).toEqual([{ url: '/api/products/p1', method: 'DELETE', body: undefined }]);
  });
});
