// @vitest-environment jsdom
import { NextIntlClientProvider } from 'next-intl';
import React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import SharedModal from '@/components/modals/FormErrorModal';
import messages from '../../messages/es.json';

const FormErrorModal = props => (
  <NextIntlClientProvider locale='es' messages={messages}>
    <SharedModal {...props} />
  </NextIntlClientProvider>
);

// T-134: the register page used to import the icons for this exact dialog
// (FcHighPriority, IoClose) and never render it - the API's rejection landed
// in `errorCode` state and nothing read it. This is the component product/add
// already had (T-119/T-127), now shared by both pages.
let container;
let root;

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe('FormErrorModal', () => {
  it('stays closed when there is no message', () => {
    act(() => {
      root.render(<FormErrorModal attentionLabel='¡Atención!' message='' fields={[]} onClose={() => {}} />);
    });

    const dialog = container.querySelector('#errors');
    expect(dialog.className).not.toMatch(/modal-open/);
    expect(dialog.querySelector('button')).toBeNull();
  });

  it('opens and lists the field errors once a message is set', () => {
    act(() => {
      root.render(
        <FormErrorModal
          attentionLabel='¡Atención!'
          message='Datos inválidos'
          fields={[{ field: 'category', message: 'La categoría es obligatoria' }]}
          onClose={() => {}}
        />
      );
    });

    const dialog = container.querySelector('#errors');
    expect(dialog.className).toMatch(/modal-open/);
    expect(dialog.textContent).toContain('¡Atención!');
    expect(dialog.textContent).toContain('Datos inválidos');
    expect(dialog.textContent).toContain('La categoría es obligatoria');
  });

  it('calls onClose when the close button is clicked', () => {
    const onClose = vi.fn();
    act(() => {
      root.render(
        <FormErrorModal attentionLabel='¡Atención!' message='Datos inválidos' fields={[]} onClose={onClose} />
      );
    });

    act(() => {
      container.querySelector('button').click();
    });

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  describe('keyboard (T-201, R18)', () => {
    const show = (message, onClose = () => {}) =>
      act(() => {
        root.render(
          <>
            <button id='save'>Guardar</button>
            <FormErrorModal attentionLabel='¡Atención!' message={message} onClose={onClose} />
          </>
        );
      });

    it('is a native modal: focus goes to the message and comes back', () => {
      show('');
      const save = container.querySelector('#save');
      save.focus();
      show('Datos inválidos');

      const dialog = container.querySelector('#errors');
      expect(dialog.open).toBe(true);
      expect(document.activeElement).toBe(dialog.querySelector('[role=alert]'));
      expect(document.activeElement.textContent).toContain('Datos inválidos');

      show('');
      expect(dialog.open).toBe(false);
      expect(document.activeElement).toBe(save);
    });

    it('returns focus even if the button lost it while it was busy', () => {
      show('');
      const save = container.querySelector('#save');
      save.focus();
      save.blur();
      show('Datos inválidos');
      show('');
      expect(document.activeElement).toBe(save);
    });

    it('Escape goes through onClose, so the form knows it closed', () => {
      const onClose = vi.fn();
      show('Datos inválidos', onClose);
      const cancel = new Event('cancel', { cancelable: true });
      act(() => {
        container.querySelector('#errors').dispatchEvent(cancel);
      });
      expect(cancel.defaultPrevented).toBe(true);
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('the close button has a name', () => {
      show('Datos inválidos');
      expect(container.querySelector('#errors button').getAttribute('aria-label')).toBe('Cerrar');
    });
  });
});
