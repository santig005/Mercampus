import { NextResponse } from 'next/server';

import { errorResponse, invalidPayload } from '@/lib/api-response';
import { markReadSchema, sendMessageSchema } from '@/lib/validators/chat';
import { assertChatEnabled, getThread, markRead, sendMessage } from '@/server/chat/chat';
import { enforceRateLimit } from '@/server/rate-limit/rateLimit';

// T-41 prototype: one conversation. src/server/chat/chat.ts checks that the
// caller is one of its two participants.
export async function GET(_req, { params }) {
  try {
    assertChatEnabled();
    return NextResponse.json(await getThread((await params).id));
  } catch (error) {
    return errorResponse(error, '[GET /api/chat/[id]]');
  }
}

export async function POST(req, { params }) {
  try {
    assertChatEnabled();
    const limited = await enforceRateLimit(req, 'chatMessage');
    if (limited) return limited;

    const parsed = sendMessageSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return invalidPayload(parsed.error);

    const message = await sendMessage((await params).id, parsed.data.text);
    return NextResponse.json({ message }, { status: 201 });
  } catch (error) {
    return errorResponse(error, '[POST /api/chat/[id]]');
  }
}

// Marks as read. Separate from GET so that reading never writes.
export async function PATCH(req, { params }) {
  try {
    assertChatEnabled();
    const parsed = markReadSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return invalidPayload(parsed.error);

    await markRead((await params).id, parsed.data.lastMessageId);
    return new NextResponse(null, { status: 204 });
  } catch (error) {
    return errorResponse(error, '[PATCH /api/chat/[id]]');
  }
}
