import { Types } from 'mongoose';
import { FollowStatus, HTTP_STATUS, MESSAGES, ProfileVisibility } from '../constants';
import { deleteLocalUploadIfExists } from '../middleware';
import { Comment, Follow, Notification, Post, Session, User, type UserDocument } from '../models';
import { ApiError, buildPaginationMeta, type PaginationMeta, parsePagination } from '../utils';
import type { UpdateProfileInput, UpdateSettingsInput } from '../validators';

const PUBLIC_USER_PROJECTION =
  'fullName username avatar coverImage bio website location visibility followersCount followingCount createdAt';

export interface ProfileView {
  user: Partial<UserDocument>;
  isFollowing: boolean;
  followStatus: FollowStatus | null;
  isPrivateRestricted: boolean;
}

class UserService {
  async getMyProfile(userId: string): Promise<UserDocument> {
    const user = await User.findById(userId);
    if (!user || !user.isActive) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, MESSAGES.USER.NOT_FOUND);
    }
    return user;
  }

  async getUserProfile(identifier: string, viewerId?: string): Promise<ProfileView> {
    const query = Types.ObjectId.isValid(identifier)
      ? { _id: identifier, isActive: true }
      : { username: identifier.toLowerCase(), isActive: true };

    const targetUser = await User.findOne(query).select(PUBLIC_USER_PROJECTION);
    if (!targetUser) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, MESSAGES.USER.NOT_FOUND);
    }

    const isOwner = viewerId === targetUser._id.toString();
    let followStatus: FollowStatus | null = null;

    if (viewerId && !isOwner) {
      const followDoc = await Follow.findOne({
        follower: viewerId,
        following: targetUser._id,
      }).select('status');
      followStatus = followDoc?.status ?? null;
    }

    const isFollowing = followStatus === FollowStatus.ACCEPTED;
    const isPrivateRestricted =
      targetUser.visibility === ProfileVisibility.PRIVATE && !isOwner && !isFollowing;

    if (isPrivateRestricted) {
      return {
        user: {
          _id: targetUser._id,
          fullName: targetUser.fullName,
          username: targetUser.username,
          avatar: targetUser.avatar,
          visibility: targetUser.visibility,
          followersCount: targetUser.followersCount,
          followingCount: targetUser.followingCount,
        },
        isFollowing: false,
        followStatus,
        isPrivateRestricted: true,
      };
    }

    return {
      user: targetUser,
      isFollowing,
      followStatus,
      isPrivateRestricted: false,
    };
  }

  async updateProfile(userId: string, input: UpdateProfileInput): Promise<UserDocument> {
    if (input.username) {
      const existing = await User.findOne({
        username: input.username,
        _id: { $ne: userId },
      });
      if (existing) {
        throw new ApiError(HTTP_STATUS.CONFLICT, MESSAGES.AUTH.USERNAME_ALREADY_EXISTS);
      }
    }

    const updatedUser = await User.findByIdAndUpdate(
      userId,
      { $set: input },
      { new: true, runValidators: true }
    );

    if (!updatedUser) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, MESSAGES.USER.NOT_FOUND);
    }

    return updatedUser;
  }

  async updateProfileImage(
    userId: string,
    field: 'avatar' | 'coverImage',
    imageUrl: string
  ): Promise<UserDocument> {
    const user = await User.findById(userId);
    if (!user || !user.isActive) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, MESSAGES.USER.NOT_FOUND);
    }

    const previousUrl = user[field];
    user[field] = imageUrl;
    await user.save();

    if (previousUrl) {
      await deleteLocalUploadIfExists(previousUrl);
    }

    return user;
  }

  async updateSettings(userId: string, input: UpdateSettingsInput): Promise<UserDocument> {
    const user = await User.findById(userId);
    if (!user || !user.isActive) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, MESSAGES.USER.NOT_FOUND);
    }

    const wasPrivate = user.visibility === ProfileVisibility.PRIVATE;
    user.visibility = input.visibility;
    await user.save();

    // If switching from private to public, auto-accept pending follow requests
    if (wasPrivate && input.visibility === ProfileVisibility.PUBLIC) {
      const pendingRequests = await Follow.find({
        following: user._id,
        status: FollowStatus.PENDING,
      });

      if (pendingRequests.length > 0) {
        const followerIds = pendingRequests.map((req) => req.follower);
        await Follow.updateMany(
          { following: user._id, status: FollowStatus.PENDING },
          { $set: { status: FollowStatus.ACCEPTED } }
        );

        await User.findByIdAndUpdate(user._id, {
          $inc: { followersCount: pendingRequests.length },
        });
        await User.updateMany(
          { _id: { $in: followerIds } },
          { $inc: { followingCount: 1 } }
        );
      }
    }

    return user;
  }

  async searchUsers(
    query: string,
    viewerId?: string,
    pageInput?: unknown,
    limitInput?: unknown
  ): Promise<{ users: Partial<UserDocument>[]; meta: PaginationMeta }> {
    const { page, limit, skip } = parsePagination(pageInput, limitInput);
    const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, 'i');

    const filter: Record<string, unknown> = {
      isActive: true,
      $or: [{ username: regex }, { fullName: regex }],
    };

    if (viewerId) {
      filter._id = { $ne: new Types.ObjectId(viewerId) };
    }

    const [users, total] = await Promise.all([
      User.find(filter)
        .select('fullName username avatar bio visibility followersCount followingCount')
        .sort({ followersCount: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit),
      User.countDocuments(filter),
    ]);

    return {
      users,
      meta: buildPaginationMeta(total, page, limit),
    };
  }

  async getSuggestions(
    userId: string,
    pageInput?: unknown,
    limitInput?: unknown
  ): Promise<{ users: Partial<UserDocument>[]; meta: PaginationMeta }> {
    const { page, limit, skip } = parsePagination(pageInput, limitInput);

    const existingFollows = await Follow.find({ follower: userId }).select('following');
    const excludedIds = [
      new Types.ObjectId(userId),
      ...existingFollows.map((f) => f.following),
    ];

    const filter = {
      _id: { $nin: excludedIds },
      isActive: true,
    };

    const [users, total] = await Promise.all([
      User.find(filter)
        .select('fullName username avatar bio visibility followersCount followingCount')
        .sort({ followersCount: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit),
      User.countDocuments(filter),
    ]);

    return {
      users,
      meta: buildPaginationMeta(total, page, limit),
    };
  }

  async exportMyData(userId: string) {
    const [user, posts, comments, following, followers, notifications] = await Promise.all([
      User.findById(userId).lean(),
      Post.find({ author: userId }).lean(),
      Comment.find({ author: userId }).lean(),
      Follow.find({ follower: userId }).populate('following', 'username fullName').lean(),
      Follow.find({ following: userId }).populate('follower', 'username fullName').lean(),
      Notification.find({ recipient: userId }).lean(),
    ]);

    return {
      exportedAt: new Date().toISOString(),
      user,
      posts,
      comments,
      following,
      followers,
      notifications,
    };
  }

  async deactivateAccount(userId: string): Promise<void> {
    await User.findByIdAndUpdate(userId, { isActive: false });
    await Session.updateMany({ userId }, { isRevoked: true });
  }

  async deleteAccount(userId: string): Promise<void> {
    const user = await User.findById(userId);
    if (!user) return;
    if (user.avatar) await deleteLocalUploadIfExists(user.avatar);
    if (user.coverImage) await deleteLocalUploadIfExists(user.coverImage);

    await Promise.all([
      Post.deleteMany({ author: userId }),
      Comment.deleteMany({ author: userId }),
      Follow.deleteMany({ $or: [{ follower: userId }, { following: userId }] }),
      Notification.deleteMany({ $or: [{ recipient: userId }, { actor: userId }] }),
      Session.deleteMany({ userId }),
      user.deleteOne(),
    ]);
  }
}

export const userService = new UserService();
