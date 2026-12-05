import mongoose, { type Document, Schema, type Types } from 'mongoose';

export interface IMute {
  muter: Types.ObjectId;
  muted: Types.ObjectId;
  createdAt: Date;
}

export type MuteDocument = Document & IMute;

const muteSchema = new Schema<IMute>(
  {
    muter: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    muted: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  },
  { timestamps: true }
);

muteSchema.index({ muter: 1, muted: 1 }, { unique: true });

export const Mute = mongoose.model<IMute>('Mute', muteSchema);
