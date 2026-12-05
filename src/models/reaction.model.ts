import mongoose, { type Document, Schema, type Types } from 'mongoose';

export const REACTION_TYPES = ['like', 'love', 'haha', 'wow', 'sad', 'angry'] as const;
export type ReactionType = (typeof REACTION_TYPES)[number];

export interface IReaction {
  post: Types.ObjectId;
  user: Types.ObjectId;
  type: ReactionType;
  createdAt: Date;
  updatedAt: Date;
}

export type ReactionDocument = Document & IReaction;

const reactionSchema = new Schema<IReaction>(
  {
    post: {
      type: Schema.Types.ObjectId,
      ref: 'Post',
      required: true,
      index: true,
    },
    user: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    type: {
      type: String,
      enum: REACTION_TYPES,
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

reactionSchema.index({ post: 1, user: 1 }, { unique: true });

export const Reaction = mongoose.model<IReaction>('Reaction', reactionSchema);
