// @vitest-environment jsdom
// T-199: the three auth forms answer every failure, and lead where the visitor
// was going.
import { ClerkAPIResponseError } from '@clerk/shared/error';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import ForgotPassword from '@/components/auth/ForgotPassword';
import SignInForm from '@/components/auth/register/SignInForm';
import SignUpForm from '@/components/auth/register/SignUpForm';
import en from '../../messages/en.json';
import es from '../../messages/es.json';

const { router, signIn, signUp, setActive, session } = vi.hoisted(() => ({
  router: { push: vi.fn() },
  signIn: { create: vi.fn(), attemptFirstFactor: vi.fn(), authenticateWithRedirect: vi.fn() },
  signUp: {
    create: vi.fn(),
    prepareEmailAddressVerification: vi.fn(),
    attemptEmailAddressVerification: vi.fn(),
  },
  setActive: vi.fn(),
  session: { isSignedIn: false },
}));

vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('@formkit/auto-animate/react', () => ({ useAutoAnimate: () => [() => {}] }));
vi.mock('@clerk/nextjs', () => ({
  ClerkLoaded: ({ children }) => children,
  ClerkLoading: () => null,
  useAuth: () => session,
  useSignIn: () => ({ isLoaded: true, signIn, setActive }),
  useSignUp: () => ({ isLoaded: true, signUp, setActive }),
}));

const ORIGIN = 'https://mercampus.test';
const WANTED = `${ORIGIN}/en/antojos/sellers/register`;
const assign = vi.fn();

const clerkError = code =>
  new ClerkAPIResponseError('raw text', { status: 422, data: [{ code, message: 'raw text' }] });

// `hidden`: jsdom hides a <dialog> opened with daisyUI's class instead of `open`.
const button = name => screen.getByRole('button', { name, hidden: true });
// Empty when there is none: the dialog is not rendered while closed (T-201).
const alertText = () =>
  screen
    .queryAllByRole('alert', { hidden: true })
    .map(node => node.querySelector('p').textContent)
    .join('');

const show = (form, locale = 'es') =>
  render(
    <NextIntlClientProvider locale={locale} messages={locale === 'es' ? es : en}>
      {form}
    </NextIntlClientProvider>
  );

const type = (container, values) => {
  for (const [selector, value] of Object.entries(values)) {
    container
      .querySelectorAll(selector)
      .forEach(field => fireEvent.change(field, { target: { value } }));
  }
};
const typeCode = container =>
  container
    .querySelectorAll('input[inputmode=numeric]')
    .forEach((field, i) => fireEvent.change(field, { target: { value: String(i + 1) } }));

// Each step leaves the form right after pressing its button.
const STEPS = {
  'sign-in': {
    call: signIn.create,
    label: { es: 'Iniciar Sesión', en: 'Sign In' },
    async press({ locale = 'es', redirectUrl } = {}) {
      const { container } = show(<SignInForm redirectUrl={redirectUrl} />, locale);
      type(container, { 'input[type=email]': 'a@b.co', 'input[type=password]': 'Abcdef123' });
      fireEvent.click(button(this.label[locale]));
    },
  },
  'sign-up': {
    call: signUp.create,
    label: { es: 'Registrarse', en: 'Sign Up' },
    async press({ locale = 'es', redirectUrl, name = 'Ana' } = {}) {
      const view = show(<SignUpForm redirectUrl={redirectUrl} />, locale);
      type(view.container, {
        'input[type=text]': name,
        'input[type=email]': 'a@b.co',
        'input[type=password]': 'Abcdef123',
      });
      fireEvent.click(button(this.label[locale]));
      return view;
    },
  },
  'sign-up code': {
    call: signUp.attemptEmailAddressVerification,
    label: { es: 'Verificar', en: 'Verify' },
    async press(options) {
      signUp.create.mockResolvedValue({ status: 'missing_requirements' });
      signUp.prepareEmailAddressVerification.mockResolvedValue({ status: 'missing_requirements' });
      const { container } = await STEPS['sign-up'].press(options);
      const label = this.label[options?.locale ?? 'es'];
      await waitFor(() => expect(button(label).disabled).toBe(false));
      typeCode(container);
      fireEvent.click(button(label));
    },
  },
  'recovery email': {
    call: signIn.create,
    label: { es: 'Enviar código de verificación', en: 'Send verification code' },
    async press({ locale = 'es' } = {}) {
      const view = show(
        <ForgotPassword setForgotPassword={() => {}} onSignedIn={() => {}} />,
        locale
      );
      type(view.container, { 'input[type=email]': 'a@b.co' });
      fireEvent.click(button(this.label[locale]));
      return view;
    },
  },
  'recovery password': {
    call: signIn.attemptFirstFactor,
    label: { es: 'Restablecer contraseña', en: 'Reset password' },
    // Through the login page, which is how people reach it.
    async press({ locale = 'es', redirectUrl } = {}) {
      signIn.create.mockResolvedValue({ status: 'needs_first_factor' });
      const { container } = show(<SignInForm redirectUrl={redirectUrl} />, locale);
      fireEvent.click(button(locale === 'es' ? /Recupérala/ : /Reset it/));
      const modal = container.querySelector('#forgot_password');
      type(modal, { 'input[type=email]': 'a@b.co' });
      fireEvent.click(button(STEPS['recovery email'].label[locale]));
      await waitFor(() => expect(button(this.label[locale])).toBeTruthy());
      type(modal, { 'input[type=password]': 'Abcdef123' });
      typeCode(modal);
      fireEvent.click(button(this.label[locale]));
    },
  },
};

beforeEach(() => {
  session.isSignedIn = false;
  vi.stubGlobal('location', { origin: ORIGIN, assign });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.resetAllMocks();
});

describe.each(Object.keys(STEPS))('R6 · %s', name => {
  const step = STEPS[name];

  it.each([
    ['a failed request', new TypeError('Failed to fetch'), es.AuthErrors?.connection],
    ['a code we do not know', clerkError('brand_new_code'), es.AuthErrors?.unknown],
  ])('%s shows a message and frees the button', async (_, error, message) => {
    step.call.mockRejectedValue(error);
    // The second recovery step needs the first one to succeed.
    await step.press();
    await waitFor(() => expect(alertText()).toBe(message));
    expect(button(step.label.es).disabled).toBe(false);
    expect(document.body.textContent).not.toMatch(/raw text|brand_new_code|[{}]/);
  });

  // Offline, Clerk does not throw: it resolves with the attempt as it was.
  it.each([
    ['nothing done yet', null, true],
    ['the status of an earlier try', 'needs_first_factor', false],
  ])('a request Clerk swallowed (%s) is a connection problem', async (_, status, onLine) => {
    step.call.mockImplementation(async () => {
      vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(onLine);
      return { status };
    });
    await step.press();
    await waitFor(() => expect(alertText()).toBe(es.AuthErrors.connection));
    expect(button(step.label.es).disabled).toBe(false);
  });

  it('clears the message on the next try', async () => {
    step.call.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await step.press();
    await waitFor(() => expect(alertText()).not.toBe(''));
    step.call.mockReturnValue(new Promise(() => {}));
    fireEvent.click(button(step.label.es));
    expect(alertText()).toBe('');
  });
});

it('R6 · sign-up does not ask for a code that was never sent', async () => {
  signUp.create.mockResolvedValue({ status: 'missing_requirements' });
  signUp.prepareEmailAddressVerification.mockImplementation(async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    return { status: 'missing_requirements' };
  });
  await STEPS['sign-up'].press();
  await waitFor(() => expect(alertText()).toBe(es.AuthErrors.connection));
  expect(screen.queryByRole('button', { name: 'Verificar', hidden: true })).toBeNull();
});

describe('R6 · an attempt that ends without a session', () => {
  it.each([
    ['sign-in', 'needs_second_factor', 'incompleteSignIn'],
    ['sign-in', 'needs_new_password', 'incompleteSignIn'],
    ['sign-up code', 'missing_requirements', 'incompleteSignUp'],
    ['sign-up code', 'abandoned', 'incompleteSignUp'],
    ['recovery password', 'needs_second_factor', 'incompleteSignIn'],
    ['recovery password', 'needs_new_password', 'incompleteSignIn'],
  ])('%s: %s says so', async (name, status, key) => {
    STEPS[name].call.mockResolvedValue({ status });
    await STEPS[name].press();
    await waitFor(() => expect(alertText()).toBe(es.AuthErrors[key]));
    expect(button(STEPS[name].label.es).disabled).toBe(false);
    expect(setActive).not.toHaveBeenCalled();
  });

  it.each(['sign-in', 'sign-up code', 'recovery password'])(
    '%s: a session that cannot be activated says so',
    async name => {
      STEPS[name].call.mockResolvedValue({ status: 'complete', createdSessionId: 's' });
      setActive.mockRejectedValue(new TypeError('Failed to fetch'));
      await STEPS[name].press();
      await waitFor(() => expect(alertText()).toBe(es.AuthErrors.connection));
      expect(router.push).not.toHaveBeenCalled();
    }
  );

  it('speaks English on the English page', async () => {
    signIn.create.mockRejectedValue(new TypeError('Failed to fetch'));
    await STEPS['sign-in'].press({ locale: 'en' });
    await waitFor(() => expect(alertText()).toBe(en.AuthErrors.connection));
  });
});

describe('T-206 · every step speaks the language of the page', () => {
  // Words of one language that the other never uses in these forms.
  const FOREIGN = {
    es: /\b(password|email|code|verify|reset|sent|your)\b/i,
    en: /[áéíóúñ¿¡]|\b(correo|clave|verificar|enviar|contra)/i,
  };
  // Everything a person can read or hear, not only the text nodes.
  const words = () =>
    [
      document.body.textContent,
      ...[...document.querySelectorAll('[aria-label]')].map(n => n.getAttribute('aria-label')),
    ].join(' ');

  it.each(Object.keys(STEPS).flatMap(name => [[name, 'es'], [name, 'en']]))(
    '%s (%s)',
    async (name, locale) => {
      STEPS[name].call.mockRejectedValue(clerkError('form_code_incorrect'));
      await STEPS[name].press({ locale });
      const { codeIncorrect } = { es, en }[locale].AuthErrors;
      await waitFor(() => expect(alertText()).toBe(codeIncorrect));
      expect(words()).not.toMatch(FOREIGN[locale]);
    }
  );

  it('the code window asks for the missing digits in English', async () => {
    signUp.create.mockResolvedValue({ status: 'missing_requirements' });
    signUp.prepareEmailAddressVerification.mockResolvedValue({ status: 'missing_requirements' });
    await STEPS['sign-up'].press({ locale: 'en' });
    await waitFor(() => expect(button('Verify')).toBeTruthy());
    fireEvent.click(button('Verify'));
    expect(alertText()).toBe(en.SignUpForm.codeMissing);
  });
});

describe('R11 · where people land', () => {
  const FLOWS = ['sign-in', 'sign-up code', 'recovery password'];

  beforeEach(() => {
    for (const name of FLOWS) {
      STEPS[name].call.mockResolvedValue({ status: 'complete', createdSessionId: 's' });
    }
  });

  it.each(FLOWS)('%s: the page they asked for', async name => {
    await STEPS[name].press({ redirectUrl: WANTED });
    await waitFor(() => expect(assign).toHaveBeenCalledWith('/en/antojos/sellers/register'));
    expect(setActive).toHaveBeenCalledWith({ session: 's' });
    expect(router.push).not.toHaveBeenCalled();
  });

  it.each(FLOWS)('%s: the listing, in the page language, otherwise', async name => {
    await STEPS[name].press({ locale: 'en', redirectUrl: 'https://evil.test/' });
    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/en/antojos'));
    expect(router.push).toHaveBeenCalledTimes(1);
    expect(assign).not.toHaveBeenCalled();
  });

  it('recovery opened with a session already leads there, once', async () => {
    session.isSignedIn = true;
    show(<SignInForm redirectUrl={WANTED} />);
    fireEvent.click(button(/Recupérala/));
    await waitFor(() => expect(assign).toHaveBeenCalledTimes(1));
  });

  it.each([
    [SignInForm, 'es', '/auth/register'],
    [SignInForm, 'en', '/en/auth/register'],
    [SignUpForm, 'es', '/auth/login'],
    [SignUpForm, 'en', '/en/auth/login'],
  ])('the link to the other form keeps it (%#)', (Form, locale, path) => {
    const { container } = show(<Form redirectUrl={WANTED} />, locale);
    const link = container.querySelector(`a[href^="${path}"]`);
    expect(link.getAttribute('href')).toBe(`${path}?redirect_url=${encodeURIComponent(WANTED)}`);
  });
});

describe('T-220 · Google', () => {
  const LABEL = { es: 'Continuar con Google', en: 'Continue with Google' };
  const press = (Form, { locale = 'es', redirectUrl } = {}) => {
    show(<Form redirectUrl={redirectUrl} />, locale);
    fireEvent.click(button(LABEL[locale]));
  };
  beforeEach(() => {
    signIn.status = 'needs_identifier';
  });

  it.each([
    [SignInForm, 'es', WANTED, '/en/antojos/sellers/register'],
    [SignUpForm, 'es', WANTED, '/en/antojos/sellers/register'],
    [SignInForm, 'es', undefined, '/antojos'],
    [SignInForm, 'en', undefined, '/en/antojos'],
    [SignUpForm, 'en', 'https://evil.test/', '/en/antojos'],
  ])('comes back to where they were going (%#)', async (Form, locale, redirectUrl, destination) => {
    press(Form, { locale, redirectUrl });
    await waitFor(() =>
      expect(signIn.authenticateWithRedirect.mock.calls).toEqual([
        [
          {
            strategy: 'oauth_google',
            redirectUrl: `/auth/callback?redirect_url=${encodeURIComponent(destination)}`,
            redirectUrlComplete: destination,
          },
        ],
      ])
    );
    expect(alertText()).toBe('');
    expect(button(LABEL[locale]).disabled).toBe(true);
  });

  it.each([
    ['a failed request', () => Promise.reject(new TypeError('x')), 'connection'],
    ['a session already open', () => Promise.reject(clerkError('session_exists')), 'sessionExists'],
    ['a request Clerk swallowed', async () => void (signIn.status = null), 'connection'],
  ])('%s shows a message and frees the button', async (_, answer, key) => {
    signIn.authenticateWithRedirect.mockImplementation(answer);
    press(SignInForm);
    await waitFor(() => expect(alertText()).toBe(es.AuthErrors[key]));
    expect(button(LABEL.es).disabled).toBe(false);
  });

  it('works again after the back button', async () => {
    press(SignInForm);
    expect(button(LABEL.es).disabled).toBe(true);
    fireEvent(window, Object.assign(new Event('pageshow'), { persisted: true }));
    expect(button(LABEL.es).disabled).toBe(false);
  });
});

describe('R19 · full name', () => {
  it('sends every word to Clerk', async () => {
    signUp.create.mockReturnValue(new Promise(() => {}));
    await STEPS['sign-up'].press({ name: 'Ana María Gómez Pérez' });
    expect(signUp.create).toHaveBeenCalledWith({
      firstName: 'Ana María',
      lastName: 'Gómez Pérez',
      emailAddress: 'a@b.co',
      password: 'Abcdef123',
    });
  });
});

describe('T-210 · the six boxes of the code', () => {
  const open = {
    'sign-up code': async locale => {
      signUp.create.mockResolvedValue({ status: 'missing_requirements' });
      signUp.prepareEmailAddressVerification.mockResolvedValue({ status: 'missing_requirements' });
      await STEPS['sign-up'].press({ locale });
    },
    'recovery password': async locale => {
      signIn.create.mockResolvedValue({ status: 'needs_first_factor' });
      await STEPS['recovery email'].press({ locale });
    },
  };
  const boxes = () => [...document.querySelectorAll('input[inputmode=numeric]')];
  // Off while the request that shows them ends.
  const ready = async () => {
    await waitFor(() => expect(boxes().every(box => !box.disabled)).toBe(true));
    // jsdom gives no focus inside a dialog without it.
    boxes()[0].closest('dialog').setAttribute('open', '');
  };
  const paste = (box, text) => fireEvent.paste(box, { clipboardData: { getData: () => text } });
  const values = () => boxes().map(box => box.value).join('');

  describe.each(Object.keys(open))('%s', name => {
    it.each([
      ['es', n => `Dígito ${n} de 6 del código`],
      ['en', n => `Code digit ${n} of 6`],
    ])('each box has a name (%s)', async (locale, label) => {
      await open[name](locale);
      await ready();
      expect(boxes().map(box => box.getAttribute('aria-label'))).toEqual(
        [1, 2, 3, 4, 5, 6].map(label)
      );
    });

    it.each(['123456', ' 123456\n', '123 456', '123-456'])(
      'pasting %j in any box fills them all',
      async text => {
        await open[name]('es');
        await ready();
        paste(boxes()[2], text);
        expect(values()).toBe('123456');
        expect(document.activeElement).toBe(boxes()[5]);
      }
    );

    it('pasting text without digits changes nothing', async () => {
      await open[name]('es');
      await ready();
      paste(boxes()[0], '12');
      paste(boxes()[0], 'hola');
      expect(values()).toBe('12');
    });
  });

  // What a phone's keyboard does with the code it offers: one input event with
  // all of it. `data` is what was inserted, and iOS does not always give it.
  const insert = (box, data, value = box.value + data) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(box, value);
    fireEvent(box, new InputEvent('input', { bubbles: true, data }));
  };

  describe.each(Object.keys(open))('T-217 · %s', name => {
    beforeEach(async () => {
      await open[name]('es');
      await ready();
    });

    it('only the first box asks the phone for the code, and none cuts it short', () => {
      expect(boxes().map(box => box.autocomplete)).toEqual(['one-time-code', ...Array(5).fill('off')]);
      // The attribute is not allowed on type=number.
      expect(boxes().map(box => box.type)).toEqual(Array(6).fill('text'));
      expect(boxes().some(box => box.hasAttribute('maxlength'))).toBe(false);
    });

    it.each([
      ['with what was inserted', '123456'],
      ['without it', null],
    ])('a code offered by the keyboard fills them all, %s', (_, data) => {
      insert(boxes()[0], data, '123456');
      expect(values()).toBe('123456');
      expect(document.activeElement).toBe(boxes()[5]);
    });

    it('a new code replaces the one that was there', () => {
      paste(boxes()[0], '999999');
      insert(boxes()[0], '123456');
      expect(values()).toBe('123456');
      insert(boxes()[3], '654321', '6543214');
      expect(values()).toBe('654321');
    });

    it('typing goes box by box, and only takes digits', () => {
      boxes()[0].focus();
      for (const digit of '123456') insert(document.activeElement, digit);
      expect(values()).toBe('123456');
      insert(boxes()[5], '7');
      expect(values()).toBe('123456');
      paste(boxes()[0], '12');
      insert(boxes()[2], 'a');
      expect(values()).toBe('12');
    });

    it('Backspace empties a box, and from an empty one goes back', () => {
      paste(boxes()[0], '123');
      insert(boxes()[2], null, '');
      expect(values()).toBe('12');
      boxes()[2].focus();
      fireEvent.keyDown(boxes()[2], { key: 'Backspace' });
      expect(document.activeElement).toBe(boxes()[1]);
    });
  });

  it('the pasted code is the one that is sent', async () => {
    signUp.attemptEmailAddressVerification.mockResolvedValue({ status: 'missing_requirements' });
    await open['sign-up code']('es');
    await ready();
    paste(boxes()[0], '123 456');
    fireEvent.click(button('Verificar'));
    await waitFor(() =>
      expect(signUp.attemptEmailAddressVerification).toHaveBeenCalledWith({ code: '123456' })
    );
  });
});
