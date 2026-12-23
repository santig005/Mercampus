// @vitest-environment jsdom
// T-217: the server never has Clerk's client, so its HTML is the spinner. The
// first browser render has to match it even when Clerk is already loaded.
import { act } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { afterEach, expect, it, vi } from 'vitest';

import SignInForm from '@/components/auth/register/SignInForm';
import SignUpForm from '@/components/auth/register/SignUpForm';
import es from '../../messages/es.json';

const clerk = vi.hoisted(() => ({ isLoaded: false }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: () => {} }) }));
vi.mock('@clerk/nextjs', () => ({
  ClerkLoaded: ({ children }) => (clerk.isLoaded ? children : null),
  ClerkLoading: ({ children }) => (clerk.isLoaded ? null : children),
  useAuth: () => ({}),
  useSignIn: () => clerk,
  useSignUp: () => clerk,
}));

let root;
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.innerHTML = '';
});

it.each([
  ['sign-in', SignInForm, true],
  ['sign-up', SignUpForm, true],
  ['sign-in', SignInForm, false],
  ['sign-up', SignUpForm, false],
])('%s hydrates what the server sent (%#)', async (_, Form, isLoaded) => {
  const page = (
    <NextIntlClientProvider locale='es' messages={es}>
      <Form />
    </NextIntlClientProvider>
  );
  clerk.isLoaded = false;
  const container = document.body.appendChild(document.createElement('div'));
  container.innerHTML = renderToString(page);
  expect(container.querySelector('.loading-infinity')).toBeTruthy();
  expect(container.querySelector('form')).toBeNull();

  clerk.isLoaded = isLoaded;
  const onRecoverableError = vi.fn();
  await act(async () => {
    root = hydrateRoot(container, page, { onRecoverableError });
  });
  expect(onRecoverableError).not.toHaveBeenCalled();
  expect(Boolean(container.querySelector('input[type=password]'))).toBe(isLoaded);
  expect(Boolean(container.querySelector('.loading-infinity'))).toBe(!isLoaded);
});
