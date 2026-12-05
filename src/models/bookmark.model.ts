import mongoose, { type Document, Schema, type Types } from 'mongoose';

export interface IBookmark {
  user: Types.ObjectId;
  post: Types.ObjectId;
  collectionName: string;
  createdAt: Date;
}

export type BookmarkDocument = Document & IBookmark;

const bookmarkSchema = new Schema<IBookmark>(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    post: { type: Schema.Types.ObjectId, ref: 'Post', required: true },
    collectionName: { type: String, trim: true, maxlength: 60, default: 'Saved' },
  },
  { timestamps: true }
);

bookmarkSchema.index({ user: 1, post: 1 }, { unique: true });

export const Bookmark = mongoose.model<IBookmark>('Bookmark', bookmarkSchema);
