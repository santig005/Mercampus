import { auth } from '@clerk/nextjs/server';
import { notFound, redirect } from 'next/navigation';
import { getTranslations } from 'next-intl/server';

import ChatThread from '@/components/chat/ChatThread';
import ConversationList from '@/components/chat/ConversationList';
import { chatIdSchema } from '@/lib/validators/chat';
import { getConversationDraft, isChatEnabled } from '@/server/chat/chat';
import { AppError } from '@/utils/lib/errors';

// T-41 prototype. The list by default, `?c=<conversation>` for a thread and
// `?product=<id>` for the first message about a product.

// Here as well as in the page: the status can still be a real 404 from here.
export async function generateMetadata() {
  if (!isChatEnabled()) notFound();
  const t = await getTranslations('Chat');
  return { title: t('title'), robots: { index: false } };
}

const validId = value => chatIdSchema.safeParse(value).data;

export default async function MessagesPage({ searchParams }) {
  if (!isChatEnabled()) notFound();

  const { userId } = await auth();
  if (!userId) redirect('/auth/login');

  const { c, product } = await searchParams;
  if (c !== undefined) {
    const conversationId = validId(c);
    if (!conversationId) notFound();
    return <ChatThread key={conversationId} conversationId={conversationId} />;
  }
  if (product !== undefined) {
    const productId = validId(product);
    if (!productId) notFound();
    let draft;
    try {
      draft = await getConversationDraft(productId);
    } catch (error) {
      if (error instanceof AppError) notFound();
      throw error;
    }
    if (draft.conversationId) redirect(`/antojos/messages?c=${draft.conversationId}`);
    return (
      <ChatThread
        key={productId}
        draft={{
          productId,
          productName: draft.productName,
          sellerName: draft.sellerName,
        }}
      />
    );
  }
  return <ConversationList />;
}
