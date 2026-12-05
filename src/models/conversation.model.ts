import mongoose, { type Document, Schema, type Types } from 'mongoose';

export type ConversationType = 'direct' | 'group';

export interface GroupSettings {
  onlyAdminsCanMessage: boolean;
  onlyAdminsCanInvite: boolean;
}

export interface IConversation {
  type: ConversationType;
  name?: string;
  description?: string;
  isPublicGroup: boolean;
  settings: GroupSettings;
  participants: Types.ObjectId[];
  admins: Types.ObjectId[];
  createdBy: Types.ObjectId;
  lastMessage?: Types.ObjectId;
  lastMessageAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export type ConversationDocument = Document & IConversation;

const conversationSchema = new Schema<IConversation>(
  {
    type: {
      type: String,
      enum: ['direct', 'group'],
      required: true,
    },
    name: {
      type: String,
      trim: true,
      maxlength: 80,
      default: '',
    },
    description: {
      type: String,
      trim: true,
      maxlength: 300,
      default: '',
    },
    isPublicGroup: {
      type: Boolean,
      default: false,
    },
    settings: {
      onlyAdminsCanMessage: { type: Boolean, default: false },
      onlyAdminsCanInvite: { type: Boolean, default: true },
    },
    participants: [
      {
        type: Schema.Types.ObjectId,
        ref: 'User',
        required: true,
      },
    ],
    admins: [
      {
        type: Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    lastMessage: {
      type: Schema.Types.ObjectId,
      ref: 'Message',
    },
    lastMessageAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

conversationSchema.index({ participants: 1, lastMessageAt: -1 });
conversationSchema.index({ type: 1, isPublicGroup: 1 });

export const Conversation = mongoose.model<IConversation>('Conversation', conversationSchema);
