// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import messages from '../../messages/es.json';
import ChatThread from '@/components/chat/ChatThread';
import { CHAT_MESSAGE_MAX } from '@/lib/validators/chat';

vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn() }) }));

const thread = {
  id: 'c1',
  role: 'seller',
  counterpart: 'Ana',
  product: { name: 'Arepa', path: null },
  hasOlder: false,
  messages: [
    {
      id: 'm1',
      text: '<img src=x onerror=alert(1)><b>hola</b>',
      fromMe: false,
      at: '2026-12-01T15:00:00Z',
    },
  ],
};
const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });

let send;
beforeEach(() => {
  send = vi.fn();
  vi.stubGlobal('fetch', async (_url, { method = 'GET', body } = {}) => {
    if (method === 'GET') return json(thread);
    if (method === 'PATCH') return new Response(null, { status: 204 });
    return send(JSON.parse(body));
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const open = () =>
  render(
    <NextIntlClientProvider locale='es' messages={messages} timeZone='America/Bogota'>
      <ChatThread conversationId='c1' />
    </NextIntlClientProvider>
  );
const type = async value => {
  const box = await screen.findByLabelText('Mensaje');
  fireEvent.change(box, { target: { value } });
};

describe('T-41 · ChatThread', () => {
  it('renders a message as text, never as markup', async () => {
    const { container } = open();
    expect(await screen.findByText(thread.messages[0].text)).toBeTruthy();
    expect(container.querySelector('img, b')).toBeNull();
  });

  it('keeps a message that failed and sends it again on retry', async () => {
    send.mockResolvedValueOnce(json({ error: 'x' }, 500));
    open();
    await type('Sí queda');
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));

    expect(await screen.findByText('No se envió.')).toBeTruthy();
    expect(screen.getByText('Sí queda')).toBeTruthy();

    send.mockResolvedValueOnce(
      json({ message: { id: 'm2', text: 'Sí queda', fromMe: true, at: '2026-12-01T15:01:00Z' } }, 201)
    );
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    await waitFor(() => expect(screen.queryByText('No se envió.')).toBeNull());
    expect(screen.getAllByText('Sí queda')).toHaveLength(1);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('blocks a message over the same limit the API enforces', async () => {
    open();
    const button = () => screen.getByRole('button', { name: 'Enviar' });
    await type('a'.repeat(CHAT_MESSAGE_MAX));
    expect(button().disabled).toBe(false);
    await type('a'.repeat(CHAT_MESSAGE_MAX + 1));
    expect(button().disabled).toBe(true);
    expect(screen.getByText(/Te pasaste por 1 carácter/)).toBeTruthy();
  });
});
