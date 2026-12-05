import mongoose, { type Document, Schema, type Types } from 'mongoose';

export type StoryType = 'text' | 'image' | 'video';

export interface IStory {
  author: Types.ObjectId;
  type: StoryType;
  content?: string;
  mediaUrl?: string;
  backgroundColor?: string;
  visibility: 'public' | 'followers';
  viewers: Types.ObjectId[];
  reactions: Array<{ user: Types.ObjectId; emoji: string }>;
  isHighlight: boolean;
  highlightTitle?: string;
  expiresAt: Date;
  createdAt: Date;
}

export type StoryDocument = Document & IStory;

const storySchema = new Schema<IStory>(
  {
    author: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: { type: String, enum: ['text', 'image', 'video'], default: 'text' },
    content: { type: String, trim: true, maxlength: 500, default: '' },
    mediaUrl: { type: String, default: '' },
    backgroundColor: { type: String, default: '#4f46e5' },
    visibility: { type: String, enum: ['public', 'followers'], default: 'public' },
    viewers: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    reactions: [
      {
        user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
        emoji: { type: String, required: true },
      },
    ],
    isHighlight: { type: Boolean, default: false },
    highlightTitle: { type: String, trim: true, maxlength: 60, default: '' },
    expiresAt: {
      type: Date,
      default: () => new Date(Date.now() + 24 * 60 * 60 * 1000),
      index: true,
    },
  },
  { timestamps: true }
);

export const Story = mongoose.model<IStory>('Story', storySchema);
