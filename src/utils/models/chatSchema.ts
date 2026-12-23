import mongoose, { Schema, type InferSchemaType, type Model } from 'mongoose';

import { CHAT_MESSAGE_MAX } from '@/lib/validators/chat';

// T-41 prototype. autoCreate/autoIndex are off so that merely loading this
// file never creates collections: with the chat switched off the database must
// not change. src/server/chat/chat.ts creates the indexes on first real use.
const PROTOTYPE_OPTIONS = { autoCreate: false, autoIndex: false } as const;

const CHAT_ROLES = ['buyer', 'seller'] as const;
export type ChatRole = (typeof CHAT_ROLES)[number];

// One per buyer and product.
const conversationSchema = new Schema(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    // Copied, so a deleted product does not leave a nameless conversation.
    productName: { type: String, required: true },
    buyerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    sellerId: { type: Schema.Types.ObjectId, ref: 'Seller', required: true },
    // The last message, copied for the list. Null until the first one is saved.
    lastMessageAt: { type: Date, default: null },
    lastMessageText: { type: String, default: '' },
    lastSenderRole: { type: String, enum: [...CHAT_ROLES, null], default: null },
    buyerReadAt: { type: Date, default: null },
    sellerReadAt: { type: Date, default: null },
  },
  { ...PROTOTYPE_OPTIONS, timestamps: true }
);
conversationSchema.index({ productId: 1, buyerId: 1 }, { unique: true });
conversationSchema.index({ buyerId: 1, lastMessageAt: -1 });
conversationSchema.index({ sellerId: 1, lastMessageAt: -1 });

const messageSchema = new Schema(
  {
    conversationId: {
      type: Schema.Types.ObjectId,
      ref: 'Conversation',
      required: true,
    },
    senderRole: { type: String, enum: CHAT_ROLES, required: true },
    text: { type: String, required: true, maxlength: CHAT_MESSAGE_MAX },
  },
  { ...PROTOTYPE_OPTIONS, timestamps: { createdAt: true, updatedAt: false } }
);
messageSchema.index({ conversationId: 1, createdAt: -1, _id: -1 });

export type ConversationDoc = InferSchemaType<typeof conversationSchema>;
export type MessageDoc = InferSchemaType<typeof messageSchema>;

export const Conversation: Model<ConversationDoc> =
  (mongoose.models.Conversation as Model<ConversationDoc>) ||
  mongoose.model<ConversationDoc>('Conversation', conversationSchema);

export const Message: Model<MessageDoc> =
  (mongoose.models.Message as Model<MessageDoc>) ||
  mongoose.model<MessageDoc>('Message', messageSchema);
