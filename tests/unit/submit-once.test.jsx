// @vitest-environment jsdom
// T-194: every button that writes shows it is working and cannot write twice.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import AddProduct from '@/app/[locale]/antojos/product/add/page.jsx';
import RegisterSeller from '@/app/[locale]/antojos/sellers/register/page.jsx';
import PqrsForm from '@/app/antojos/pqrs/page.jsx';
import SignInForm from '@/components/auth/register/SignInForm';
import SignUpForm from '@/components/auth/register/SignUpForm';
import ForgotPassword from '@/components/auth/ForgotPassword';
import ImageGrid from '@/components/general/ImageGrid';
import SubmitButton from '@/components/general/SubmitButton';
import EditProductForm from '@/components/products/edit/EditProductForm';
import EditSellerForm from '@/components/seller/EditSellerForm';
import Schedule from '@/components/seller/Schedule';
import { deleteProduct, updateProduct } from '@/services/productService';
import { updateSeller } from '@/services/sellerService';

// Stable references: the components list these in effect dependencies.
const { router, sellerContext, signIn, signUp, setActive } = vi.hoisted(() => ({
  router: { push: vi.fn(), replace: vi.fn() },
  sellerContext: {
    seller: { _id: 's1', businessName: 'Arepas', university: 'U', phoneNumber: '3001234567' },
    setSeller: () => {},
    dbUser: {},
    setDbUser: () => {},
    loading: false,
  },
  signIn: { create: vi.fn(), attemptFirstFactor: vi.fn() },
  signUp: { create: vi.fn(), prepareEmailAddressVerification: vi.fn() },
  setActive: vi.fn(),
}));

vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('next-intl', () => ({
  useLocale: () => 'es',
  useTranslations: () =>
    Object.assign((key, values) => (values?.hours ? `${key}-${values.hours}` : key), {
      rich: key => key,
    }),
}));
vi.mock('@formkit/auto-animate/react', () => ({ useAutoAnimate: () => [() => {}] }));
vi.mock('@clerk/nextjs', () => ({
  ClerkLoaded: ({ children }) => children,
  ClerkLoading: () => null,
  useAuth: () => ({ isSignedIn: false }),
  useSignIn: () => ({ isLoaded: true, signIn, setActive }),
  useSignUp: () => ({ isLoaded: true, signUp, setActive }),
}));
vi.mock('@/context/SellerContext', () => ({
  useSeller: () => sellerContext,
  useCheckSeller: () => ({ checkedSeller: true }),
}));
vi.mock('@/services/sellerService', () => ({ updateSeller: vi.fn() }));
vi.mock('@/services/productService', () => ({
  updateProduct: vi.fn(),
  deleteProduct: vi.fn(),
  getCategoriesBySection: async () => [],
}));
vi.mock('@/services/scheduleService', () => ({
  getSchedules: async () => ({
    schedules: [{ _id: 'a', day: 'Lunes', startTime: '08:00', endTime: '17:00' }],
  }),
}));

const pending = () => new Promise(() => {});
// `hidden`: jsdom hides a <dialog> opened with daisyUI's class instead of `open`.
const button = name => screen.getByRole('button', { name, hidden: true });

function pressTwice(name) {
  fireEvent.click(button(name));
  // The label is still the accessible name while the spinner shows.
  expect(button(name).getAttribute('aria-busy')).toBe('true');
  expect(button(name).disabled).toBe(true);
  fireEvent.click(button(name));
}

function fill(container, values) {
  for (const [selector, value] of Object.entries(values)) {
    container
      .querySelectorAll(selector)
      .forEach(field => fireEvent.change(field, { target: { value } }));
  }
}

// T-198: an incomplete form is stopped before the request.
async function fillRequired(container) {
  fill(container, {
    'input[name=name], input[name=businessName], textarea[name=description]': 'x',
    'input[name=price]': '7000',
    'input[name=phoneNumber]': '3001234567',
  });
  const category = container.querySelectorAll('input[role=combobox]')[1];
  if (category) {
    fireEvent.keyDown(category, { key: 'ArrowDown' });
    fireEvent.click((await screen.findAllByRole('option'))[0]);
  } else {
    fireEvent.click(screen.getByText('universityPlaceholder'));
    fireEvent.click(screen.getByText('Universidad EAFIT'));
  }
  fireEvent.change(container.querySelector('input[type=file]'), {
    target: { files: [new File(['x'], 'a.png', { type: 'image/png' })] },
  });
  await waitFor(() => expect(container.querySelector('img[src="/a.png"]')).toBeTruthy());
}

const PRODUCT = { _id: 'p1', name: 'Arepa', price: 8000, description: 'Rica', category: ['Dulces'], images: ['/a.png'] };

beforeEach(() => {
  // jsdom has no showModal().
  HTMLDialogElement.prototype.showModal = () => {};
  HTMLDialogElement.prototype.close = () => {};
  vi.stubGlobal('fetch', vi.fn(pending));
  vi.stubGlobal('alert', vi.fn());
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

describe('T-194 · a write happens once per press', () => {
  it('SubmitButton is idle by default', () => {
    render(<SubmitButton>Guardar</SubmitButton>);
    expect(button('Guardar').hasAttribute('aria-busy')).toBe(false);
    expect(button('Guardar').disabled).toBe(false);
  });

  it('PQRS form', () => {
    const { container } = render(<PqrsForm />);
    fill(container, { 'input[type=email]': 'a@b.co', 'input[name=description]': 'x' });
    fireEvent.change(container.querySelector('select'), {
      target: { value: container.querySelectorAll('option')[1].value },
    });
    pressTwice('Enviar');
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('PQRS form can be sent again after a failure', async () => {
    fetch.mockRejectedValue(new Error('offline'));
    const { container } = render(<PqrsForm />);
    fireEvent.submit(container.querySelector('form'));
    await screen.findByText('Error al enviar la solicitud PQRS.');
    expect(button('Enviar').disabled).toBe(false);
  });

  it('seller profile: save', () => {
    updateSeller.mockImplementation(pending);
    render(<EditSellerForm checklist={null} />);
    pressTwice('saveButton');
    expect(updateSeller).toHaveBeenCalledTimes(1);
  });

  it('seller profile: open now, and cancelling it', async () => {
    let finish;
    updateSeller.mockImplementation(() => new Promise(resolve => (finish = resolve)));
    render(<EditSellerForm checklist={null} />);
    fireEvent.click(button('openForHours-2'));
    // The row already shows "cancel", which waits for the first write.
    expect(button('cancel').disabled).toBe(true);
    finish({});
    await waitFor(() => expect(button('cancel').disabled).toBe(false));
    fireEvent.click(button('cancel'));
    expect(button('openForHours-2').disabled).toBe(true);
    expect(updateSeller).toHaveBeenCalledTimes(2);
  });

  it('product edit: save blocks delete too', () => {
    updateProduct.mockImplementation(pending);
    render(<EditProductForm product={PRODUCT} />);
    pressTwice('saveButton');
    fireEvent.click(button('deleteButton'));
    expect(updateProduct).toHaveBeenCalledTimes(1);
    expect(deleteProduct).not.toHaveBeenCalled();
  });

  it('product edit: delete, usable again after a failure', async () => {
    let fail;
    deleteProduct.mockImplementation(() => new Promise((_, reject) => (fail = reject)));
    render(<EditProductForm product={PRODUCT} />);
    fireEvent.click(button('deleteButton'));
    fireEvent.click(button('deleteConfirm'));
    expect(button('deleteButton').getAttribute('aria-busy')).toBe('true');
    expect(button('deleteButton').disabled).toBe(true);
    fireEvent.click(button('deleteButton'));
    expect(deleteProduct).toHaveBeenCalledTimes(1);
    fail(new Error('500'));
    await waitFor(() => expect(button('deleteButton').disabled).toBe(false));
  });

  it('schedules: save', async () => {
    render(<Schedule />);
    await screen.findByRole('button', { name: 'saveSchedulesButton' });
    pressTwice('saveSchedulesButton');
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('photo delete', () => {
    render(<ImageGrid title='Fotos' initialImages={['/a.png', '/b.png']} onUpdateImages={() => {}} />);
    const [first, second] = screen.getAllByRole('button', { name: 'remove' });
    fireEvent.click(first);
    expect(first.getAttribute('aria-busy')).toBe('true');
    fireEvent.click(first);
    fireEvent.click(second);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  // These three already disabled the button during the request, but released it
  // on success, while the next page was still loading.
  it.each([
    ['new product', AddProduct],
    ['seller registration', RegisterSeller],
  ])('%s: stays busy after a successful write', async (_, Form) => {
    fetch.mockImplementation(async url => ({
      ok: true,
      json: async () => (url === '/api/images' ? { url: '/a.png' } : {}),
    }));
    const { container } = render(<Form />);
    await fillRequired(container);
    fetch.mockClear();
    fireEvent.submit(button('submit').closest('form'));
    await waitFor(() => expect(router.push).toHaveBeenCalled());
    fireEvent.submit(button('submit').closest('form'));
    expect(button('submit').disabled).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('login: stays busy after signing in', async () => {
    signIn.create.mockResolvedValue({ status: 'complete' });
    const { container } = render(<SignInForm />);
    fill(container, { 'input[type=email]': 'a@b.co', 'input[type=password]': 'Abcdef123' });
    pressTwice('submit');
    await waitFor(() => expect(router.push).toHaveBeenCalled());
    expect(button('submit').disabled).toBe(true);
    expect(signIn.create).toHaveBeenCalledTimes(1);
  });

  it('register', () => {
    signUp.create.mockImplementation(pending);
    const { container } = render(<SignUpForm />);
    fill(container, {
      'input[type=text]': 'Ana',
      'input[type=email]': 'a@b.co',
      'input[type=password]': 'Abcdef123',
    });
    pressTwice('submit');
    expect(signUp.create).toHaveBeenCalledTimes(1);
  });

  it('password recovery', () => {
    signIn.create.mockImplementation(pending);
    const { container } = render(<ForgotPassword setForgotPassword={() => {}} />);
    fill(container, { 'input[type=email]': 'a@b.co' });
    pressTwice('sendCode');
    expect(signIn.create).toHaveBeenCalledTimes(1);
  });
});
