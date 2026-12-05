import mongoose, { type Document, Schema, type Types } from 'mongoose';
import { FollowStatus } from '../constants';

export interface IFollow {
  follower: Types.ObjectId;
  following: Types.ObjectId;
  status: FollowStatus;
  createdAt: Date;
  updatedAt: Date;
}

export type FollowDocument = Document & IFollow;

const followSchema = new Schema<IFollow>(
  {
    follower: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    following: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: Object.values(FollowStatus),
      default: FollowStatus.ACCEPTED,
    },
  },
  {
    timestamps: true,
  }
);

followSchema.index({ follower: 1, following: 1 }, { unique: true });
followSchema.index({ following: 1, status: 1 });
followSchema.index({ follower: 1, status: 1 });

export const Follow = mongoose.model<IFollow>('Follow', followSchema);
