'use client';
import React, { useState } from 'react';
import SubmitButton from '@/components/general/SubmitButton';
import InputFields from '@/components/auth/register/InputFields';
import { pqrsTypes } from '@/utils/resources/pqrs';
import { supportWhatsAppUrl } from '@/utils/resources/support';
import { TbBrandWhatsapp } from 'react-icons/tb';
export default function PqrsForm() {
  const [pqrs, setPqrs] = useState({
    email: '',
    description: '',
    type: '',
  });
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [message, setMessage] = useState(null);
  const [sending, setSending] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (sending) return;
    setSending(true);
    const emailToSend = isAnonymous ? '' : pqrs.email;

    try {
      const response = await fetch('/api/pqrs', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ ...pqrs, email: emailToSend }),
      });

      if (!response.ok) {
        throw new Error('Error al enviar la solicitud PQRS.');
      }
      setMessage({ type: 'success', text: 'Solicitud enviada correctamente.' });
      setPqrs({ email: '', description: '', type: '' });
    } catch (error) {
      setMessage({ type: 'error', text: 'Error al enviar la solicitud PQRS.' });
    }
    setSending(false);
  };

  return (
    <div className="max-w-3xl mx-auto p-8 bg-base-200 text-base-content rounded-lg shadow-lg">
      <h1 className="text-3xl font-bold text-center mb-8">Formulario PQRS</h1>

      {message && (
        <div
          className={`mb-4 p-4 text-center rounded-lg ${
            message.type === 'success' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
          }`}
        >
          {message.text}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-8">
        <div className="flex items-center mb-4">
          <label className="text-lg font-semibold mr-4" htmlFor="pqrs-anonymous">
            Anónimo
          </label>
          <input
            id="pqrs-anonymous"
            type="checkbox"
            checked={isAnonymous}
            onChange={() => setIsAnonymous(!isAnonymous)}
            className="checkbox"
          />
        </div>

        {!isAnonymous && (
          <div>
            <InputFields
              title="Correo Electrónico"
              type="email"
              placeholder="Ingresa tu correo electrónico"
              value={pqrs.email}
              onChange={(e) => setPqrs({ ...pqrs, email: e.target.value })}
              name="email"
              required
            />
          </div>
        )}

        <div>
          <label className="block text-lg font-semibold mb-2" htmlFor="pqrs-type">
            Tipo de Solicitud
          </label>
          <select
            id="pqrs-type"
            className="select select-bordered w-full"
            value={pqrs.type}
            onChange={(e) => setPqrs({ ...pqrs, type: e.target.value })}
            required
          >
            <option value="" disabled>
              Selecciona un tipo
            </option>
            {pqrsTypes.map((type, index) => (
              <option key={index} value={type}>
                {type}
              </option>
            ))}
          </select>
        </div>

        <div>
          <InputFields
            title="Descripción"
            type="text"
            placeholder="Escribe los detalles de tu solicitud"
            value={pqrs.description}
            onChange={(e) => setPqrs({ ...pqrs, description: e.target.value })}
            name="description"
            required
          />
        </div>

        <div className="flex justify-between">
        <a
            href={supportWhatsAppUrl('Hola Mercampus. Tengo una solicitud PQRS. Podrías ayudarme?')}
            target="_blank"
            rel="noopener noreferrer"
            className="btn btn-secondary"
          >
            O hablar con soporte <TbBrandWhatsapp className='icon'></TbBrandWhatsapp>
          </a>
          <SubmitButton className="btn-primary" busy={sending}>
            Enviar
          </SubmitButton>
        </div>
      </form>
    </div>
  );
}
