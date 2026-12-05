import { Types } from 'mongoose';
import { HTTP_STATUS } from '../constants';
import { Block, Mute, Report, type ReportStatus, type ReportTargetType, User } from '../models';
import { ApiError } from '../utils';

class SafetyService {
  async blockUser(blockerId: string, targetUserId: string): Promise<void> {
    if (blockerId === targetUserId) {
      throw new ApiError(HTTP_STATUS.BAD_REQUEST, 'Cannot block yourself');
    }
    const exists = await User.exists({ _id: targetUserId });
    if (!exists) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, 'User not found');
    }

    await Block.findOneAndUpdate(
      { blocker: blockerId, blocked: targetUserId },
      { blocker: blockerId, blocked: targetUserId },
      { upsert: true }
    );
  }

  async unblockUser(blockerId: string, targetUserId: string): Promise<void> {
    await Block.findOneAndDelete({ blocker: blockerId, blocked: targetUserId });
  }

  async getBlockedUsers(blockerId: string) {
    const docs = await Block.find({ blocker: blockerId })
      .populate('blocked', 'fullName username avatar')
      .lean();
    return docs.map((d) => d.blocked).filter(Boolean);
  }

  async muteUser(muterId: string, targetUserId: string): Promise<void> {
    if (muterId === targetUserId) {
      throw new ApiError(HTTP_STATUS.BAD_REQUEST, 'Cannot mute yourself');
    }
    await Mute.findOneAndUpdate(
      { muter: muterId, muted: targetUserId },
      { muter: muterId, muted: targetUserId },
      { upsert: true }
    );
  }

  async unmuteUser(muterId: string, targetUserId: string): Promise<void> {
    await Mute.findOneAndDelete({ muter: muterId, muted: targetUserId });
  }

  async getMutedUsers(muterId: string) {
    const docs = await Mute.find({ muter: muterId })
      .populate('muted', 'fullName username avatar')
      .lean();
    return docs.map((d) => d.muted).filter(Boolean);
  }

  async getExcludedUserIds(viewerId: string): Promise<Types.ObjectId[]> {
    const [blockedByMe, blockedMe, mutedByMe] = await Promise.all([
      Block.find({ blocker: viewerId }).select('blocked').lean(),
      Block.find({ blocked: viewerId }).select('blocker').lean(),
      Mute.find({ muter: viewerId }).select('muted').lean(),
    ]);

    const ids = new Set<string>();
    for (const b of blockedByMe) ids.add(b.blocked.toString());
    for (const b of blockedMe) ids.add(b.blocker.toString());
    for (const m of mutedByMe) ids.add(m.muted.toString());

    return Array.from(ids).map((id) => new Types.ObjectId(id));
  }

  async createReport(params: {
    reporterId: string;
    targetType: ReportTargetType;
    targetId: string;
    reason: string;
    details?: string;
  }) {
    return Report.create({
      reporter: params.reporterId,
      targetType: params.targetType,
      targetId: params.targetId,
      reason: params.reason,
      details: params.details ?? '',
    });
  }

  async getModerationQueue(status?: ReportStatus) {
    const filter = status ? { status } : {};
    return Report.find(filter)
      .populate('reporter', 'fullName username')
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();
  }

  async reviewReport(
    reportId: string,
    moderatorId: string,
    status: ReportStatus,
    moderatorNote?: string
  ) {
    const updated = await Report.findByIdAndUpdate(
      reportId,
      { status, reviewedBy: moderatorId, moderatorNote },
      { new: true }
    );
    if (!updated) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Report not found');
    }
    return updated;
  }
}

export const safetyService = new SafetyService();
