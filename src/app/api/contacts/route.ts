import { NextResponse } from 'next/server';

import { logger } from '@/lib/logger';
import { contactSchema } from '@/lib/validators/contact';
import { enforceRateLimit } from '@/server/rate-limit/rateLimit';
import { saveContact } from '@/server/contacts/saveContact';

// T-144: counts a tap on "contact by WhatsApp". Open to visitors without a
// session, since most buyers have none.
//
// Always the same empty 204, saved or not - over the limit, malformed, hidden
// store, owner's own tap - so the answer says nothing about the store or the
// product. The browser does not read it either.
export async function POST(req: Request) {
  try {
    const limited = await enforceRateLimit(req, 'contact');
    if (!limited) {
      const parsed = contactSchema.safeParse(await req.json().catch(() => null));
      if (parsed.success) await saveContact(parsed.data);
    }
  } catch (error) {
    logger.error('[POST /api/contacts]', error);
  }

  return new NextResponse(null, { status: 204 });
}
