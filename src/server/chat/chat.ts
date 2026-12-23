import type { Types } from 'mongoose';

import { publicSellerFilter } from '@/lib/public-visibility';
import { chatIdSchema } from '@/lib/validators/chat';
import { connectDB } from '@/utils/connectDB';
import { getAuthenticatedUser } from '@/utils/lib/auth';
import { AppError } from '@/utils/lib/errors';
import { type ChatRole, Conversation, Message } from '@/utils/models/chatSchema';
import { Product } from '@/utils/models/productSchema';
import { Seller } from '@/utils/models/sellerSchema';
import { User } from '@/utils/models/userSchema';

/**
 * T-41 prototype: every read and write of the chat. Nothing here takes an
 * identity as an argument; each function asks the session who is calling.
 */

const PAGE = 50;
const PREVIEW_MAX = 120;

/** Read on every call, not at build time. Only the exact string turns it on. */
export const isChatEnabled = () => process.env.CHAT_ENABLED === 'true';

/** First line of every chat handler: switched off, the API does not exist. */
export function assertChatEnabled() {
  if (!isChatEnabled()) throw new AppError('No encontrado.', 404);
}

let indexes: Promise<unknown> | undefined;

async function chatUser() {
  const user = await getAuthenticatedUser();
  await connectDB();
  indexes ??= Promise.all([Conversation.createIndexes(), Message.createIndexes()]);
  try {
    await indexes;
  } catch (error) {
    indexes = undefined;
    throw error;
  }
  return user;
}

type ChatUser = Awaited<ReturnType<typeof chatUser>>;

function roleIn(
  conversation: { buyerId: Types.ObjectId; sellerId: Types.ObjectId },
  user: ChatUser
): ChatRole | null {
  if (conversation.buyerId.equals(user._id)) return 'buyer';
  if (user.sellerId && conversation.sellerId.equals(user.sellerId)) return 'seller';
  return null;
}

/**
 * The only way to reach one conversation. An outsider gets the same 404 as a
 * missing id, so the answer never confirms that a conversation exists.
 */
async function openAsParticipant(conversationId: string) {
  const user = await chatUser();
  const conversation = chatIdSchema.safeParse(conversationId).success
    ? await Conversation.findById(conversationId).lean()
    : null;
  const role = conversation && roleIn(conversation, user);
  if (!conversation || !role) throw new AppError('Conversación no encontrada.', 404);
  return { conversation, role };
}

export async function listConversations() {
  const user = await chatUser();
  const mine: Array<Record<string, Types.ObjectId>> = [{ buyerId: user._id }];
  if (user.sellerId) mine.push({ sellerId: user.sellerId });

  const conversations = await Conversation.find({
    $or: mine,
    lastMessageAt: { $ne: null },
  })
    .sort({ lastMessageAt: -1 })
    .limit(PAGE)
    .lean();

  const [sellers, buyers] = await Promise.all([
    Seller.find({ _id: { $in: conversations.map(c => c.sellerId) } })
      .select('businessName')
      .lean(),
    User.find({ _id: { $in: conversations.map(c => c.buyerId) } })
      .select('name')
      .lean(),
  ]);
  const names = new Map<string, string>([
    ...sellers.map(s => [String(s._id), s.businessName] as const),
    ...buyers.map(b => [String(b._id), b.name] as const),
  ]);

  return conversations.map(c => {
    const role = roleIn(c, user);
    const readAt = role === 'buyer' ? c.buyerReadAt : c.sellerReadAt;
    const fromMe = c.lastSenderRole === role;
    return {
      id: String(c._id),
      productName: c.productName,
      counterpart: names.get(String(role === 'buyer' ? c.sellerId : c.buyerId)) ?? null,
      lastMessage: { text: c.lastMessageText, at: c.lastMessageAt, fromMe },
      unread: !fromMe && (!readAt || c.lastMessageAt! > readAt),
    };
  });
}

/** The newest messages, oldest first. Does not mark anything as read. */
export async function getThread(conversationId: string) {
  const { conversation, role } = await openAsParticipant(conversationId);
  const [counterpart, product, newest] = await Promise.all([
    role === 'buyer'
      ? Seller.findById(conversation.sellerId).select('businessName').lean()
      : User.findById(conversation.buyerId).select('name').lean(),
    Product.findById(conversation.productId).select('section').lean(),
    Message.find({ conversationId: conversation._id })
      .sort({ createdAt: -1, _id: -1 })
      .limit(PAGE + 1)
      .lean(),
  ]);

  return {
    id: String(conversation._id),
    role,
    counterpart:
      counterpart && 'businessName' in counterpart
        ? counterpart.businessName
        : (counterpart?.name ?? null),
    product: {
      name: conversation.productName,
      // Null once the product is deleted: there is no page left to link to.
      path: product ? `/${product.section}/${conversation.productId}` : null,
    },
    hasOlder: newest.length > PAGE,
    messages: newest
      .slice(0, PAGE)
      .reverse()
      .map(m => ({
        id: String(m._id),
        text: m.text,
        fromMe: m.senderRole === role,
        at: m.createdAt,
      })),
  };
}

async function saveMessage(
  conversationId: Types.ObjectId,
  senderRole: ChatRole,
  text: string
) {
  const message = await Message.create({ conversationId, senderRole, text });
  // The filter keeps a slower, older write from replacing a newer preview.
  await Conversation.updateOne(
    {
      _id: conversationId,
      $or: [{ lastMessageAt: null }, { lastMessageAt: { $lte: message.createdAt } }],
    },
    {
      $set: {
        lastMessageAt: message.createdAt,
        lastMessageText: text.slice(0, PREVIEW_MAX),
        lastSenderRole: senderRole,
      },
    }
  );
  return { id: String(message._id), text, fromMe: true, at: message.createdAt };
}

export async function sendMessage(conversationId: string, text: string) {
  const { conversation, role } = await openAsParticipant(conversationId);
  return saveMessage(conversation._id, role, text);
}

/**
 * Marks as read up to a message the caller really received, not up to "now":
 * one that arrived in between must stay unread.
 */
export async function markRead(conversationId: string, lastMessageId: string) {
  const { conversation, role } = await openAsParticipant(conversationId);
  const seen = await Message.findOne({
    _id: lastMessageId,
    conversationId: conversation._id,
  })
    .select('createdAt')
    .lean();
  if (!seen) throw new AppError('Mensaje no encontrado.', 404);
  const field = role === 'buyer' ? 'buyerReadAt' : 'sellerReadAt';
  await Conversation.updateOne(
    { _id: conversation._id },
    { $max: { [field]: seen.createdAt } }
  );
}

/** What the "first message" screen needs, and the thread if there is one. */
export async function getConversationDraft(productId: string) {
  const user = await chatUser();
  const product = await Product.findById(productId).select('name sellerId').lean();
  // Same rule as the listings: no first contact with a seller nobody can see.
  const seller =
    product &&
    (await Seller.findOne({ _id: product.sellerId, ...publicSellerFilter() })
      .select('businessName')
      .lean());
  if (!product || !seller) throw new AppError('Producto no encontrado.', 404);
  if (user.sellerId && seller._id.equals(user.sellerId)) {
    throw new AppError('No puedes escribirte a ti mismo.', 409);
  }

  const existing = await Conversation.findOne({ productId, buyerId: user._id })
    .select('_id')
    .lean();
  return {
    buyerId: user._id,
    sellerId: seller._id,
    sellerName: seller.businessName,
    productName: product.name,
    conversationId: existing ? String(existing._id) : null,
  };
}

const isDuplicateKey = (error: unknown) =>
  (error as { code?: unknown } | null)?.code === 11000;

export async function startConversation(productId: string, text: string) {
  const { buyerId, sellerId, productName } = await getConversationDraft(productId);
  const upsert = () =>
    Conversation.findOneAndUpdate(
      { productId, buyerId },
      { $setOnInsert: { sellerId, productName } },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    ).lean();
  // A double tap makes two upserts race; the unique index stops the second,
  // and by then the conversation exists.
  const conversation = await upsert().catch(error => {
    if (!isDuplicateKey(error)) throw error;
    return upsert();
  });
  await saveMessage(conversation._id, 'buyer', text);
  return { conversationId: String(conversation._id) };
}
