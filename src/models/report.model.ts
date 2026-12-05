import mongoose, { type Document, Schema, type Types } from 'mongoose';

export type ReportTargetType = 'user' | 'post' | 'comment' | 'community';
export type ReportStatus = 'pending' | 'reviewed' | 'resolved' | 'dismissed';

export interface IReport {
  reporter: Types.ObjectId;
  targetType: ReportTargetType;
  targetId: Types.ObjectId;
  reason: string;
  details?: string;
  status: ReportStatus;
  reviewedBy?: Types.ObjectId;
  moderatorNote?: string;
  createdAt: Date;
  updatedAt: Date;
}

export type ReportDocument = Document & IReport;

const reportSchema = new Schema<IReport>(
  {
    reporter: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    targetType: {
      type: String,
      enum: ['user', 'post', 'comment', 'community'],
      required: true,
    },
    targetId: { type: Schema.Types.ObjectId, required: true, index: true },
    reason: { type: String, required: true, trim: true, maxlength: 120 },
    details: { type: String, trim: true, maxlength: 1000, default: '' },
    status: {
      type: String,
      enum: ['pending', 'reviewed', 'resolved', 'dismissed'],
      default: 'pending',
      index: true,
    },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    moderatorNote: { type: String, trim: true, maxlength: 500 },
  },
  { timestamps: true }
);

export const Report = mongoose.model<IReport>('Report', reportSchema);
