import mongoose, { type Document, Schema, type Types } from 'mongoose';

export type PostVisibility = 'public' | 'followers';
export type PostType = 'text' | 'image' | 'video' | 'poll' | 'question';
export type PostStatus = 'published' | 'draft' | 'scheduled';

export interface PollOption {
  _id: Types.ObjectId;
  text: string;
  votes: Types.ObjectId[];
}

export interface IPost {
  author: Types.ObjectId;
  postType: PostType;
  content: string;
  image?: string;
  videoUrl?: string;
  hashtags: string[];
  mentions: string[];
  locationTag?: string;
  poll?: {
    options: PollOption[];
    expiresAt?: Date;
  };
  repostOf?: Types.ObjectId;
  status: PostStatus;
  scheduledAt?: Date;
  isPinned: boolean;
  visibility: PostVisibility;
  reactionsCount: number;
  commentsCount: number;
  repostsCount: number;
  viewsCount: number;
  createdAt: Date;
  updatedAt: Date;
}

export type PostDocument = Document & IPost;

const postSchema = new Schema<IPost>(
  {
    author: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    postType: {
      type: String,
      enum: ['text', 'image', 'video', 'poll', 'question'],
      default: 'text',
      index: true,
    },
    content: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2500,
    },
    image: {
      type: String,
      default: '',
    },
    videoUrl: {
      type: String,
      default: '',
    },
    hashtags: {
      type: [String],
      default: [],
      index: true,
    },
    mentions: {
      type: [String],
      default: [],
    },
    locationTag: {
      type: String,
      trim: true,
      maxlength: 120,
      default: '',
    },
    poll: {
      options: [
        {
          text: { type: String, required: true, trim: true, maxlength: 100 },
          votes: [{ type: Schema.Types.ObjectId, ref: 'User' }],
        },
      ],
      expiresAt: { type: Date },
    },
    repostOf: {
      type: Schema.Types.ObjectId,
      ref: 'Post',
    },
    status: {
      type: String,
      enum: ['published', 'draft', 'scheduled'],
      default: 'published',
      index: true,
    },
    scheduledAt: {
      type: Date,
    },
    isPinned: {
      type: Boolean,
      default: false,
    },
    visibility: {
      type: String,
      enum: ['public', 'followers'],
      default: 'public',
    },
    reactionsCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    commentsCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    repostsCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    viewsCount: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  {
    timestamps: true,
  }
);

postSchema.index({ createdAt: -1 });
postSchema.index({ author: 1, createdAt: -1 });
postSchema.index({ content: 'text', hashtags: 'text' });

export const Post = mongoose.model<IPost>('Post', postSchema);
