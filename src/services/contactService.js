import { logger } from '@/lib/logger';
import { jsonBody } from '@/services/browserApi';

const REPEAT_AFTER_MS = 30 * 60 * 1000;

// Remembers the tap in this tab only. sessionStorage throws when the browser
// blocks it; counting a repeated tap is better than losing the first one.
function isRepeated({ place, productId, sellerId }) {
  try {
    const key = `contact:${place}:${productId ?? sellerId}`;
    const last = Number(sessionStorage.getItem(key));
    if (last && Date.now() - last < REPEAT_AFTER_MS) return true;
    sessionStorage.setItem(key, String(Date.now()));
  } catch {
    // Blocked or full.
  }
  return false;
}

/**
 * T-144: tells the server that somebody tapped "contact by WhatsApp".
 *
 * Returns nothing and never throws: WhatsApp is opening at the same time, and
 * nothing here may delay or stop it. `keepalive` lets the request finish when
 * the phone leaves the page for the app.
 */
export function countContact(contact) {
  if (isRepeated(contact)) return;

  const ignore = error => logger.warn('the WhatsApp contact was not counted', error);
  try {
    fetch('/api/contacts', { method: 'POST', keepalive: true, ...jsonBody(contact) }).catch(ignore);
  } catch (error) {
    ignore(error);
  }
}
