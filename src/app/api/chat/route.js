import { NextResponse } from 'next/server';

import { errorResponse, invalidPayload } from '@/lib/api-response';
import { startConversationSchema } from '@/lib/validators/chat';
import {
  assertChatEnabled,
  listConversations,
  startConversation,
} from '@/server/chat/chat';
import { enforceRateLimit } from '@/server/rate-limit/rateLimit';

// T-41 prototype: the caller's conversations, and starting one from a product.
export async function GET() {
  try {
    assertChatEnabled();
    return NextResponse.json({ conversations: await listConversations() });
  } catch (error) {
    return errorResponse(error, '[GET /api/chat]');
  }
}

export async function POST(req) {
  try {
    assertChatEnabled();
    const limited = await enforceRateLimit(req, 'chatStart');
    if (limited) return limited;

    const parsed = startConversationSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return invalidPayload(parsed.error);

    const { productId, text } = parsed.data;
    return NextResponse.json(await startConversation(productId, text), { status: 201 });
  } catch (error) {
    return errorResponse(error, '[POST /api/chat]');
  }
}
