// @vitest-environment jsdom
// T-205: a form is not sent while one of its photos is still uploading. Real
// copy, InputFields and ImageGrid; only the network, Clerk's context and the
// router are stand-ins, and the upload answers when the test says so.
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import en from '../../messages/en.json';
import es from '../../messages/es.json';
import AddProduct from '@/app/[locale]/antojos/product/add/page.jsx';
import RegisterSeller from '@/app/[locale]/antojos/sellers/register/page.jsx';
import EditProductForm from '@/components/products/edit/EditProductForm';
import EditSellerForm from '@/components/seller/EditSellerForm';
import { SellerProvider } from '@/context/SellerContext';

const { router, compress } = vi.hoisted(() => ({
  router: { push: vi.fn() },
  compress: vi.fn(),
}));
// The store's status reads it on its own; these tests are about the forms.
vi.mock('@/services/scheduleService', () => ({ getSchedules: async () => ({ schedules: [] }) }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('@/lib/compressImageForUpload', () => ({ compressImageForUpload: compress }));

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
  description: 'Las de siempre',
  university: 'Universidad EAFIT',
  phoneNumber: 3001234567,
};

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

let answerUpload;
const writes = () =>
  fetch.mock.calls
    .filter(([url]) => url !== '/api/images')
    .map(([, { body }]) => JSON.parse(body));

beforeEach(() => {
  answerUpload = undefined;
  compress.mockImplementation(async file => file);
  vi.stubGlobal(
    'fetch',
    vi.fn(url =>
      url === '/api/images'
        ? new Promise((resolve, reject) => {
            answerUpload = { resolve, reject };
          })
        : Promise.resolve(json({}))
    )
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

const field = name => document.querySelector(`input[name="${name}"], textarea[name="${name}"]`);
const type = (name, value) => fireEvent.change(field(name), { target: { value } });

const FORMS = {
  'add product': {
    form: <AddProduct />,
    copy: ['AddProductPage', 'submit'],
    fill: async () => {
      type('name', 'Brownie');
      type('price', '7000');
      type('description', 'De chocolate');
      fireEvent.keyDown(document.querySelectorAll('input[role=combobox]')[1], { key: 'ArrowDown' });
      fireEvent.click((await screen.findAllByRole('option'))[0]);
    },
    photoIn: body => body.images,
    withPhoto: [PHOTO],
  },
  'edit product': {
    form: <EditProductForm product={PRODUCT} />,
    copy: ['EditProductForm', 'saveButton'],
    fill: async () => type('name', 'Arepa de choclo'),
    photoIn: body => body.images,
    withPhoto: [...PRODUCT.images, PHOTO],
    withoutPhoto: PRODUCT.images,
  },
  register: {
    form: <RegisterSeller />,
    seller: 'None',
    copy: ['SellerRegister', 'submit'],
    fill: async () => {
      type('businessName', 'Arepas Pepe');
      type('description', 'Ricas');
      type('phoneNumber', '3001234567');
      fireEvent.click(document.querySelector('button[aria-haspopup=listbox]'));
      fireEvent.click(screen.getByText('Universidad EIA'));
    },
    photoIn: body => body.logo,
    withPhoto: PHOTO,
  },
  'edit profile': {
    form: <EditSellerForm checklist={null} />,
    copy: ['EditSellerForm', 'saveButton'],
    fill: async () => type('slogan', 'Ricas'),
    photoIn: body => body.logo,
    withPhoto: PHOTO,
    withoutPhoto: undefined,
  },
};

const show = ({ form, seller = SELLER }, locale = 'es') =>
  render(
    <NextIntlClientProvider locale={locale} messages={MESSAGES[locale]}>
      <SellerProvider initialUser={{ role: 'seller' }} initialSeller={seller}>
        {form}
      </SellerProvider>
    </NextIntlClientProvider>
  );
const submitButton = ({ copy: [namespace, key] }, locale = 'es') =>
  screen.getByRole('button', { name: MESSAGES[locale][namespace][key] });
const pickPhoto = () =>
  fireEvent.change(document.querySelector('input[type=file]'), {
    target: { files: [new File(['x'], 'photo.jpg', { type: 'image/jpeg' })] },
  });
const reason = (locale = 'es') => screen.queryByText(MESSAGES[locale].ImageGrid.waitForUpload);

describe.each(Object.entries(FORMS))('%s', (_, form) => {
  it('pressing save before the upload answers sends nothing; after it, the photo goes', async () => {
    show(form);
    await form.fill();
    pickPhoto();
    fireEvent.click(submitButton(form));
    // Enter in a field, or anything else that submits without the button.
    fireEvent.submit(submitButton(form).form);
    await waitFor(() => expect(answerUpload).toBeTruthy());
    fireEvent.click(submitButton(form));

    expect(writes()).toEqual([]);
    expect(submitButton(form).disabled).toBe(true);
    expect(reason().closest('[role=status]')).toBeTruthy();

    await act(async () => answerUpload.resolve(json({ url: PHOTO })));
    expect(reason()).toBeNull();
    fireEvent.click(submitButton(form));
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(form.photoIn(writes()[0])).toEqual(form.withPhoto);
  });

  it.each([
    ['answers an error', () => answerUpload.resolve(json({ error: 'x' }, 500))],
    ['loses the connection', () => answerUpload.reject(new TypeError('Failed to fetch'))],
  ])('an upload that %s releases the button', async (__, fail) => {
    show(form);
    pickPhoto();
    await waitFor(() => expect(answerUpload).toBeTruthy());
    expect(submitButton(form).disabled).toBe(true);
    await act(async () => fail());

    expect(screen.getByRole('alert').textContent).toBe(es.ImageGrid.uploadFailed);
    expect(submitButton(form).disabled).toBe(false);
    expect(reason()).toBeNull();
  });

  it('a photo that cannot be shrunk releases the button', async () => {
    compress.mockResolvedValue(null);
    show(form);
    pickPhoto();
    expect(submitButton(form).disabled).toBe(true);
    expect((await screen.findByRole('alert')).textContent).toBe(es.ImageGrid.tooLarge);
    expect(submitButton(form).disabled).toBe(false);
  });

  it('gives the reason in English too', async () => {
    show(form, 'en');
    pickPhoto();
    expect(reason('en')).toBeTruthy();
    expect(submitButton(form, 'en').disabled).toBe(true);
  });
});

it.each(['edit product', 'edit profile'])(
  '%s can be saved without the photo that failed',
  async name => {
    const form = FORMS[name];
    show(form);
    pickPhoto();
    await waitFor(() => expect(answerUpload).toBeTruthy());
    await act(async () => answerUpload.reject(new TypeError('Failed to fetch')));
    fireEvent.click(submitButton(form));
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(form.photoIn(writes()[0])).toEqual(form.withoutPhoto);
  }
);

it('edit product: a product can still be deleted while a photo uploads', () => {
  show(FORMS['edit product']);
  pickPhoto();
  expect(screen.getByRole('button', { name: es.EditProductForm.deleteButton }).disabled).toBe(false);
});

// T-217: the file goes only once nothing saved points to it.
describe('a photo taken out of the form', () => {
  const OLD = 'https://ik.imagekit.io/test/old.jpg';
  const OTHER = 'https://ik.imagekit.io/test/other.jpg';
  // In the order they are sent.
  let requests;
  let answers;
  beforeEach(() => {
    requests = [];
    answers = { save: async () => json({}), DELETE: async () => json({}) };
    fetch.mockImplementation(async (url, { method = 'GET', body } = {}) => {
      if (url === '/api/images' && method === 'POST') return json({ url: PHOTO, fileId: 'new-file' });
      requests.push([url === '/api/images' ? 'DELETE' : 'save', JSON.parse(body)]);
      return answers[requests.at(-1)[0]]();
    });
  });

  const edit = images => ({
    ...FORMS['edit product'],
    form: <EditProductForm product={{ ...PRODUCT, images }} />,
  });
  const profile = logo => ({ ...FORMS['edit profile'], seller: { ...SELLER, logo } });
  const removeFirst = () => fireEvent.click(document.querySelector('[data-remove-photo] button'));
  const upload = async () => {
    const before = document.querySelectorAll('[data-remove-photo]').length;
    await act(async () => pickPhoto());
    await waitFor(() =>
      expect(document.querySelectorAll('[data-remove-photo]')).toHaveLength(before + 1)
    );
  };
  const save = form => act(async () => fireEvent.click(submitButton(form)));
  const deleted = () => requests.filter(([kind]) => kind === 'DELETE').map(([, body]) => body);

  it.each([
    ['edit product', () => edit([OLD, OTHER]), [OTHER]],
    ['edit profile', () => profile(OLD), PHOTO],
  ])('%s: leaving without saving deletes nothing; saving deletes it after', async (name, build, kept) => {
    const form = build();
    show(form);
    removeFirst();
    if (name === 'edit profile') await upload();
    expect(requests).toEqual([]);
    expect(submitButton(form).disabled).toBe(false);

    await save(form);
    expect(requests.map(([kind]) => kind)).toEqual(['save', 'DELETE']);
    expect(form.photoIn(requests[0][1])).toEqual(kept);
    expect(deleted()).toEqual([{ url: OLD }]);
    expect(router.push).toHaveBeenCalledTimes(1);
  });

  it.each(Object.keys(FORMS))('%s: one uploaded and removed goes at the save, by its id', async name => {
    const form = name === 'edit product' ? edit([OLD]) : FORMS[name];
    show(form);
    await form.fill();
    await upload();
    // The last one: the product being edited already has another.
    fireEvent.click([...document.querySelectorAll('[data-remove-photo] button')].at(-1));
    expect(requests).toEqual([]);
    if (name === 'add product') {
      // A product needs a photo; this one has another address.
      fetch.mockImplementationOnce(async () => json({ url: OTHER, fileId: 'other-file' }));
      await upload();
    }
    await save(form);
    expect(deleted()).toEqual([{ url: PHOTO, fileId: 'new-file' }]);
  });

  it('a save that fails deletes nothing, and the next one that works does', async () => {
    const form = edit([OLD, OTHER]);
    answers.save = async () => json({ error: 'x' }, 500);
    show(form);
    removeFirst();
    await save(form);
    expect(deleted()).toEqual([]);
    expect(router.push).not.toHaveBeenCalled();

    answers.save = async () => json({});
    await save(form);
    expect(deleted()).toEqual([{ url: OLD }]);
  });

  it.each([
    ['is refused', async () => json({ error: 'x' }, 403)],
    ['fails', async () => json({ error: 'x' }, 500)],
    ['loses the connection', async () => Promise.reject(new TypeError('Failed to fetch'))],
  ])('a delete that %s does not touch the save', async (_, answer) => {
    const form = edit([OLD, OTHER]);
    answers.DELETE = answer;
    show(form);
    removeFirst();
    await save(form);
    expect(deleted()).toHaveLength(1);
    expect(router.push).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('a photo the product still has is not deleted', async () => {
    // The same file twice, once with ImageKit's query string.
    const form = edit([`${OLD}?updatedAt=1`, OLD]);
    show(form);
    removeFirst();
    await save(form);
    expect(requests.map(([kind]) => kind)).toEqual(['save']);
  });

  it('a photo removed while the save is on its way is still in the product', async () => {
    const form = edit([OLD, OTHER]);
    let finish;
    answers.save = () => new Promise(resolve => (finish = () => resolve(json({}))));
    show(form);
    await save(form);
    removeFirst();
    await act(async () => finish());
    expect(deleted()).toEqual([]);
  });

  it('a store saved without a logo keeps the one it had, and its file', async () => {
    const form = profile(OLD);
    show(form);
    expect(screen.queryByText(es.EditSellerForm.logoKept)).toBeNull();
    removeFirst();
    expect(screen.getByText(es.EditSellerForm.logoKept)).toBeTruthy();
    await save(form);
    // The API reads a missing logo as "no change".
    expect(form.photoIn(requests[0][1])).toBeUndefined();
    expect(deleted()).toEqual([]);
  });

  // T-82: the server deletes the ones the product had saved.
  it('deleting the product takes along the photos uploaded and removed unsaved', async () => {
    show(edit([OLD, OTHER]));
    await upload();
    fireEvent.click([...document.querySelectorAll('[data-remove-photo] button')].at(-1));
    fetch.mockImplementation(async (url, { body } = {}) => {
      if (url === '/api/images') requests.push(['DELETE', JSON.parse(body)]);
      return json({});
    });
    removeFirst();
    fireEvent.click(screen.getByRole('button', { name: es.EditProductForm.deleteButton }));
    await act(async () =>
      fireEvent.click(screen.getByRole('button', { name: es.EditProductForm.deleteConfirm }))
    );
    expect(deleted()).toEqual([{ url: PHOTO, fileId: 'new-file' }]);
  });
});
