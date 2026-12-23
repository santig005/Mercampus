import { z } from 'zod';

export const CHAT_MESSAGE_MAX = 1000;

export const chatIdSchema = z
  .string()
  .regex(/^[a-f\d]{24}$/i, 'El id no es válido');

const text = z
  .string({ error: 'El mensaje es obligatorio' })
  .trim()
  .min(1, { error: 'El mensaje no puede estar vacío' })
  .max(CHAT_MESSAGE_MAX, {
    error: `El mensaje no puede superar ${CHAT_MESSAGE_MAX} caracteres`,
  });

// Zod drops undeclared keys, so a forged sender or seller id never gets past
// these: the server derives both.
export const sendMessageSchema = z.object({ text });
export const startConversationSchema = z.object({ productId: chatIdSchema, text });
export const markReadSchema = z.object({ lastMessageId: chatIdSchema });
