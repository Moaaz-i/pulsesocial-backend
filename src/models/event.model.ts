import mongoose, { type Document, Schema, type Types } from 'mongoose';

export interface IEvent {
  title: string;
  description: string;
  organizer: Types.ObjectId;
  community?: Types.ObjectId;
  startAt: Date;
  endAt?: Date;
  location: string;
  isOnline: boolean;
  isLiveStream: boolean;
  streamStatus: 'scheduled' | 'live' | 'ended';
  attendees: Types.ObjectId[];
  createdAt: Date;
  updatedAt: Date;
}

export type EventDocument = Document & IEvent;

const eventSchema = new Schema<IEvent>(
  {
    title: { type: String, required: true, trim: true, maxlength: 140 },
    description: { type: String, trim: true, maxlength: 2000, default: '' },
    organizer: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    community: { type: Schema.Types.ObjectId, ref: 'Conversation' },
    startAt: { type: Date, required: true, index: true },
    endAt: { type: Date },
    location: { type: String, trim: true, maxlength: 200, default: 'Online' },
    isOnline: { type: Boolean, default: true },
    isLiveStream: { type: Boolean, default: false },
    streamStatus: {
      type: String,
      enum: ['scheduled', 'live', 'ended'],
      default: 'scheduled',
    },
    attendees: [{ type: Schema.Types.ObjectId, ref: 'User' }],
  },
  { timestamps: true }
);

export const Event = mongoose.model<IEvent>('Event', eventSchema);
