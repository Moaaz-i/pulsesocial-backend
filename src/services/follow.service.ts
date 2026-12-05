import { FollowStatus, HTTP_STATUS, MESSAGES, ProfileVisibility } from '../constants';
import { Follow, User, type UserDocument } from '../models';
import { emitToUser } from '../sockets';
import { ApiError, buildPaginationMeta, type PaginationMeta, parsePagination } from '../utils';
import { notificationService } from './notification.service';

export interface FollowActionResult {
  status: FollowStatus;
  message: string;
}

class FollowService {
  async followUser(followerId: string, targetUserId: string): Promise<FollowActionResult> {
    if (followerId === targetUserId) {
      throw new ApiError(HTTP_STATUS.BAD_REQUEST, MESSAGES.USER.CANNOT_FOLLOW_SELF);
    }

    const targetUser = await User.findOne({ _id: targetUserId, isActive: true });
    if (!targetUser) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, MESSAGES.USER.NOT_FOUND);
    }

    const existing = await Follow.findOne({
      follower: followerId,
      following: targetUserId,
    });

    if (existing) {
      const msg =
        existing.status === FollowStatus.PENDING
          ? MESSAGES.USER.FOLLOW_REQUEST_SENT
          : MESSAGES.USER.ALREADY_FOLLOWING;
      throw new ApiError(HTTP_STATUS.CONFLICT, msg);
    }

    const status =
      targetUser.visibility === ProfileVisibility.PRIVATE
        ? FollowStatus.PENDING
        : FollowStatus.ACCEPTED;

    await Follow.create({
      follower: followerId,
      following: targetUserId,
      status,
    });

    if (status === FollowStatus.ACCEPTED) {
      await Promise.all([
        User.findByIdAndUpdate(followerId, { $inc: { followingCount: 1 } }),
        User.findByIdAndUpdate(targetUserId, { $inc: { followersCount: 1 } }),
      ]);

      const actor = await User.findById(followerId).select('fullName username');
      emitToUser(targetUserId, 'notification:follow', {
        followerId,
        status,
      });
      await notificationService.notify({
        recipientId: targetUserId,
        actorId: followerId,
        type: 'follow',
        title: 'New follower',
        body: `${actor?.fullName ?? 'Someone'} started following you`,
        link: `/u/${actor?.username ?? ''}`,
      });

      return { status, message: MESSAGES.USER.FOLLOWED };
    }

    const actor = await User.findById(followerId).select('fullName username');
    emitToUser(targetUserId, 'notification:follow_request', {
      followerId,
      status,
    });
    await notificationService.notify({
      recipientId: targetUserId,
      actorId: followerId,
      type: 'follow_request',
      title: 'Follow request',
      body: `${actor?.fullName ?? 'Someone'} requested to follow you`,
      link: '/requests',
    });

    return { status, message: MESSAGES.USER.FOLLOW_REQUEST_SENT };
  }

  async unfollowUser(followerId: string, targetUserId: string): Promise<void> {
    if (followerId === targetUserId) {
      throw new ApiError(HTTP_STATUS.BAD_REQUEST, MESSAGES.USER.CANNOT_FOLLOW_SELF);
    }

    const existing = await Follow.findOneAndDelete({
      follower: followerId,
      following: targetUserId,
    });

    if (!existing) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, MESSAGES.USER.NOT_FOLLOWING);
    }

    if (existing.status === FollowStatus.ACCEPTED) {
      await Promise.all([
        User.findByIdAndUpdate(followerId, { $inc: { followingCount: -1 } }),
        User.findByIdAndUpdate(targetUserId, { $inc: { followersCount: -1 } }),
      ]);
    }
  }

  async acceptFollowRequest(ownerId: string, requesterId: string): Promise<void> {
    const request = await Follow.findOne({
      follower: requesterId,
      following: ownerId,
      status: FollowStatus.PENDING,
    });

    if (!request) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, MESSAGES.USER.REQUEST_NOT_FOUND);
    }

    request.status = FollowStatus.ACCEPTED;
    await request.save();

    await Promise.all([
      User.findByIdAndUpdate(requesterId, { $inc: { followingCount: 1 } }),
      User.findByIdAndUpdate(ownerId, { $inc: { followersCount: 1 } }),
    ]);

    const owner = await User.findById(ownerId).select('fullName username');
    emitToUser(requesterId, 'notification:follow_accepted', {
      userId: ownerId,
    });
    await notificationService.notify({
      recipientId: requesterId,
      actorId: ownerId,
      type: 'follow_accepted',
      title: 'Follow request accepted',
      body: `${owner?.fullName ?? 'Someone'} accepted your follow request`,
      link: `/u/${owner?.username ?? ''}`,
    });
  }

  async rejectFollowRequest(ownerId: string, requesterId: string): Promise<void> {
    const deleted = await Follow.findOneAndDelete({
      follower: requesterId,
      following: ownerId,
      status: FollowStatus.PENDING,
    });

    if (!deleted) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, MESSAGES.USER.REQUEST_NOT_FOUND);
    }
  }

  async getFollowers(
    targetUserId: string,
    viewerId?: string,
    pageInput?: unknown,
    limitInput?: unknown
  ): Promise<{ users: Partial<UserDocument>[]; meta: PaginationMeta }> {
    await this.ensureCanViewConnections(targetUserId, viewerId);

    const { page, limit, skip } = parsePagination(pageInput, limitInput);
    const filter = { following: targetUserId, status: FollowStatus.ACCEPTED };

    const [docs, total] = await Promise.all([
      Follow.find(filter)
        .populate('follower', 'fullName username avatar bio visibility')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Follow.countDocuments(filter),
    ]);

    const users = docs
      .map((doc) => doc.follower as unknown as Partial<UserDocument>)
      .filter(Boolean);

    return {
      users,
      meta: buildPaginationMeta(total, page, limit),
    };
  }

  async getFollowing(
    targetUserId: string,
    viewerId?: string,
    pageInput?: unknown,
    limitInput?: unknown
  ): Promise<{ users: Partial<UserDocument>[]; meta: PaginationMeta }> {
    await this.ensureCanViewConnections(targetUserId, viewerId);

    const { page, limit, skip } = parsePagination(pageInput, limitInput);
    const filter = { follower: targetUserId, status: FollowStatus.ACCEPTED };

    const [docs, total] = await Promise.all([
      Follow.find(filter)
        .populate('following', 'fullName username avatar bio visibility')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Follow.countDocuments(filter),
    ]);

    const users = docs
      .map((doc) => doc.following as unknown as Partial<UserDocument>)
      .filter(Boolean);

    return {
      users,
      meta: buildPaginationMeta(total, page, limit),
    };
  }

  async getPendingRequests(
    ownerId: string,
    pageInput?: unknown,
    limitInput?: unknown
  ): Promise<{ requests: Partial<UserDocument>[]; meta: PaginationMeta }> {
    const { page, limit, skip } = parsePagination(pageInput, limitInput);
    const filter = { following: ownerId, status: FollowStatus.PENDING };

    const [docs, total] = await Promise.all([
      Follow.find(filter)
        .populate('follower', 'fullName username avatar bio')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      Follow.countDocuments(filter),
    ]);

    const requests = docs
      .map((doc) => doc.follower as unknown as Partial<UserDocument>)
      .filter(Boolean);

    return {
      requests,
      meta: buildPaginationMeta(total, page, limit),
    };
  }

  private async ensureCanViewConnections(
    targetUserId: string,
    viewerId?: string
  ): Promise<void> {
    const targetUser = await User.findOne({ _id: targetUserId, isActive: true }).select(
      'visibility'
    );
    if (!targetUser) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, MESSAGES.USER.NOT_FOUND);
    }

    if (
      targetUser.visibility === ProfileVisibility.PUBLIC ||
      viewerId === targetUserId
    ) {
      return;
    }

    if (viewerId) {
      const isFollower = await Follow.exists({
        follower: viewerId,
        following: targetUserId,
        status: FollowStatus.ACCEPTED,
      });
      if (isFollower) return;
    }

    throw new ApiError(HTTP_STATUS.FORBIDDEN, MESSAGES.USER.PRIVATE_PROFILE);
  }
}

export const followService = new FollowService();
