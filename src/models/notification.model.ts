import mongoose, { type Document, Schema, type Types } from 'mongoose';

export type NotificationType =
  | 'follow'
  | 'follow_request'
  | 'follow_accepted'
  | 'reaction'
  | 'comment'
  | 'message'
  | 'group_invite';

export interface INotification {
  recipient: Types.ObjectId;
  actor?: Types.ObjectId;
  type: NotificationType;
  title: string;
  body: string;
  link: string;
  isRead: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export type NotificationDocument = Document & INotification;

const notificationSchema = new Schema<INotification>(
  {
    recipient: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    actor: {
      type: Schema.Types.ObjectId,
      ref: 'User',
    },
    type: {
      type: String,
      enum: [
        'follow',
        'follow_request',
        'follow_accepted',
        'reaction',
        'comment',
        'message',
        'group_invite',
      ],
      required: true,
    },
    title: {
      type: String,
      required: true,
      maxlength: 140,
    },
    body: {
      type: String,
      required: true,
      maxlength: 300,
    },
    link: {
      type: String,
      default: '/',
    },
    isRead: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

notificationSchema.index({ recipient: 1, createdAt: -1 });

export const Notification = mongoose.model<INotification>(
  'Notification',
  notificationSchema
);
