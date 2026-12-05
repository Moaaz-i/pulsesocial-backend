import { Types } from 'mongoose';
import { FollowStatus, HTTP_STATUS, ProfileVisibility } from '../constants';
import { deleteLocalUploadIfExists } from '../middleware';
import {
  Bookmark,
  Comment,
  Follow,
  Post,
  type PostStatus,
  type PostType,
  type PostVisibility,
  Reaction,
  type ReactionType,
  User,
} from '../models';
import { emitToUser } from '../sockets';
import { ApiError, buildPaginationMeta, type PaginationMeta, parsePagination } from '../utils';
import { notificationService } from './notification.service';
import { safetyService } from './safety.service';

export interface EnrichedPost {
  _id: Types.ObjectId;
  author: unknown;
  postType: PostType;
  content: string;
  image?: string;
  videoUrl?: string;
  hashtags: string[];
  locationTag?: string;
  poll?: unknown;
  repostOf?: unknown;
  status: PostStatus;
  isPinned: boolean;
  visibility: PostVisibility;
  reactionsCount: number;
  commentsCount: number;
  repostsCount: number;
  viewsCount: number;
  myReaction: ReactionType | null;
  isBookmarked: boolean;
  reactionSummary: Partial<Record<ReactionType, number>>;
  createdAt: Date;
  updatedAt: Date;
}

function extractHashtagsAndMentions(text: string) {
  const hashtags = Array.from(
    new Set(
      (text.match(/#([a-zA-Z0-9_\u0600-\u06FF]+)/g) ?? []).map((t) =>
        t.slice(1).toLowerCase()
      )
    )
  );
  const mentions = Array.from(
    new Set((text.match(/@([a-zA-Z0-9_]+)/g) ?? []).map((m) => m.slice(1).toLowerCase()))
  );
  return { hashtags, mentions };
}

class PostService {
  async getFeed(
    viewerId?: string,
    pageInput?: unknown,
    limitInput?: unknown
  ): Promise<{ posts: EnrichedPost[]; meta: PaginationMeta }> {
    const { page, limit, skip } = parsePagination(pageInput, limitInput);
    const excludedIds = viewerId ? await safetyService.getExcludedUserIds(viewerId) : [];

    let filter: Record<string, unknown> = {
      status: 'published',
      visibility: 'public',
      author: { $nin: excludedIds },
    };

    const publicUsers = await User.find({
      visibility: ProfileVisibility.PUBLIC,
      isActive: true,
    }).select('_id');
    const publicUserIds = publicUsers.map((u) => u._id);

    if (viewerId) {
      const followingDocs = await Follow.find({
        follower: viewerId,
        status: FollowStatus.ACCEPTED,
      }).select('following');
      const followingIds = followingDocs.map((f) => f.following);

      filter = {
        status: 'published',
        author: { $nin: excludedIds },
        $or: [
          { author: new Types.ObjectId(viewerId) },
          { author: { $in: followingIds } },
          { visibility: 'public', author: { $in: publicUserIds } },
        ],
      };
    } else {
      filter = {
        status: 'published',
        visibility: 'public',
        author: { $in: publicUserIds },
      };
    }

    const [posts, total] = await Promise.all([
      Post.find(filter)
        .populate('author', 'fullName username avatar visibility isVerified')
        .populate({
          path: 'repostOf',
          populate: { path: 'author', select: 'fullName username avatar isVerified' },
        })
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Post.countDocuments(filter),
    ]);

    const enriched = await this.enrichPosts(posts, viewerId);
    return { posts: enriched, meta: buildPaginationMeta(total, page, limit) };
  }

  async getVideoFeed(
    viewerId?: string,
    pageInput?: unknown,
    limitInput?: unknown
  ): Promise<{ posts: EnrichedPost[]; meta: PaginationMeta }> {
    const { page, limit, skip } = parsePagination(pageInput, limitInput);
    const excludedIds = viewerId ? await safetyService.getExcludedUserIds(viewerId) : [];

    const filter = {
      status: 'published',
      visibility: 'public',
      postType: 'video',
      author: { $nin: excludedIds },
    };

    const [posts, total] = await Promise.all([
      Post.find(filter)
        .populate('author', 'fullName username avatar visibility isVerified')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Post.countDocuments(filter),
    ]);

    const enriched = await this.enrichPosts(posts, viewerId);
    return { posts: enriched, meta: buildPaginationMeta(total, page, limit) };
  }

  async getUserPosts(
    targetUserId: string,
    viewerId?: string,
    pageInput?: unknown,
    limitInput?: unknown
  ): Promise<{ posts: EnrichedPost[]; meta: PaginationMeta }> {
    const targetUser = await User.findOne({ _id: targetUserId, isActive: true }).select(
      'visibility'
    );
    if (!targetUser) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, 'User not found');
    }

    const isOwner = viewerId === targetUserId;
    let isFollower = false;
    if (viewerId && !isOwner) {
      isFollower = Boolean(
        await Follow.exists({
          follower: viewerId,
          following: targetUserId,
          status: FollowStatus.ACCEPTED,
        })
      );
    }

    if (targetUser.visibility === ProfileVisibility.PRIVATE && !isOwner && !isFollower) {
      return { posts: [], meta: buildPaginationMeta(0, 1, 20) };
    }

    const { page, limit, skip } = parsePagination(pageInput, limitInput);
    const filter: Record<string, unknown> = { author: targetUserId, status: 'published' };
    if (!isOwner && !isFollower) {
      filter.visibility = 'public';
    }

    const [posts, total] = await Promise.all([
      Post.find(filter)
        .populate('author', 'fullName username avatar visibility isVerified')
        .populate({
          path: 'repostOf',
          populate: { path: 'author', select: 'fullName username avatar isVerified' },
        })
        .sort({ isPinned: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Post.countDocuments(filter),
    ]);

    const enriched = await this.enrichPosts(posts, viewerId);
    return { posts: enriched, meta: buildPaginationMeta(total, page, limit) };
  }

  async getDrafts(userId: string) {
    return Post.find({ author: userId, status: { $in: ['draft', 'scheduled'] } })
      .sort({ updatedAt: -1 })
      .lean();
  }

  async createPost(
    authorId: string,
    content: string,
    visibility: PostVisibility = 'public',
    image = '',
    options?: {
      postType?: PostType;
      videoUrl?: string;
      locationTag?: string;
      pollOptions?: string[];
      status?: PostStatus;
      scheduledAt?: Date;
      repostOf?: string;
    }
  ): Promise<EnrichedPost> {
    const { hashtags, mentions } = extractHashtagsAndMentions(content);

    let postType: PostType = options?.postType ?? 'text';
    if (options?.videoUrl) postType = 'video';
    else if (image) postType = 'image';
    else if (options?.pollOptions && options.pollOptions.length >= 2) postType = 'poll';

    const post = await Post.create({
      author: authorId,
      postType,
      content,
      image,
      videoUrl: options?.videoUrl ?? '',
      hashtags,
      mentions,
      locationTag: options?.locationTag ?? '',
      poll:
        options?.pollOptions && options.pollOptions.length >= 2
          ? {
              options: options.pollOptions.map((text) => ({
                text,
                votes: [],
              })),
            }
          : undefined,
      repostOf: options?.repostOf ? new Types.ObjectId(options.repostOf) : undefined,
      status: options?.status ?? 'published',
      scheduledAt: options?.scheduledAt,
      visibility,
    });

    if (options?.repostOf) {
      await Post.findByIdAndUpdate(options.repostOf, { $inc: { repostsCount: 1 } });
    }

    const populated = await Post.findById(post._id)
      .populate('author', 'fullName username avatar visibility isVerified')
      .populate({
        path: 'repostOf',
        populate: { path: 'author', select: 'fullName username avatar isVerified' },
      })
      .lean();

    const [enriched] = await this.enrichPosts(populated ? [populated] : [], authorId);
    return enriched;
  }

  async updatePost(
    postId: string,
    userId: string,
    updates: { content?: string; status?: PostStatus; visibility?: PostVisibility }
  ) {
    const post = await Post.findById(postId);
    if (!post) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Post not found');
    }
    if (post.author.toString() !== userId) {
      throw new ApiError(HTTP_STATUS.FORBIDDEN, 'You can only edit your own posts');
    }

    if (updates.content !== undefined) {
      post.content = updates.content;
      const { hashtags, mentions } = extractHashtagsAndMentions(updates.content);
      post.hashtags = hashtags;
      post.mentions = mentions;
    }
    if (updates.status !== undefined) post.status = updates.status;
    if (updates.visibility !== undefined) post.visibility = updates.visibility;
    await post.save();

    return Post.findById(post._id)
      .populate('author', 'fullName username avatar visibility isVerified')
      .lean();
  }

  async togglePinPost(postId: string, userId: string): Promise<{ isPinned: boolean }> {
    const post = await Post.findById(postId);
    if (!post) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Post not found');
    }
    if (post.author.toString() !== userId) {
      throw new ApiError(HTTP_STATUS.FORBIDDEN, 'You can only pin your own posts');
    }

    const nextPinned = !post.isPinned;
    if (nextPinned) {
      await Post.updateMany({ author: userId, isPinned: true }, { isPinned: false });
    }
    post.isPinned = nextPinned;
    await post.save();
    return { isPinned: nextPinned };
  }

  async votePoll(postId: string, userId: string, optionIndex: number) {
    const post = await Post.findById(postId);
    if (!post || !post.poll?.options?.length) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Poll not found');
    }
    if (optionIndex < 0 || optionIndex >= post.poll.options.length) {
      throw new ApiError(HTTP_STATUS.BAD_REQUEST, 'Invalid poll option');
    }

    for (const opt of post.poll.options) {
      opt.votes = opt.votes.filter((v) => v.toString() !== userId);
    }
    post.poll.options[optionIndex].votes.push(new Types.ObjectId(userId));
    await post.save();

    return post.poll;
  }

  async deletePost(postId: string, userId: string): Promise<void> {
    const post = await Post.findById(postId);
    if (!post) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Post not found');
    }
    if (post.author.toString() !== userId) {
      throw new ApiError(HTTP_STATUS.FORBIDDEN, 'You can only delete your own posts');
    }

    if (post.image) {
      await deleteLocalUploadIfExists(post.image);
    }
    if (post.videoUrl) {
      await deleteLocalUploadIfExists(post.videoUrl);
    }

    await Promise.all([
      post.deleteOne(),
      Comment.deleteMany({ post: postId }),
      Reaction.deleteMany({ post: postId }),
      Bookmark.deleteMany({ post: postId }),
    ]);
  }

  async toggleReaction(
    postId: string,
    userId: string,
    type: ReactionType
  ): Promise<{ myReaction: ReactionType | null; reactionsCount: number }> {
    const post = await Post.findById(postId);
    if (!post) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Post not found');
    }

    const existing = await Reaction.findOne({ post: postId, user: userId });

    if (existing) {
      if (existing.type === type) {
        await existing.deleteOne();
        post.reactionsCount = Math.max(0, post.reactionsCount - 1);
        await post.save();
        return { myReaction: null, reactionsCount: post.reactionsCount };
      }
      existing.type = type;
      await existing.save();
      return { myReaction: type, reactionsCount: post.reactionsCount };
    }

    await Reaction.create({ post: postId, user: userId, type });
    post.reactionsCount += 1;
    await post.save();

    if (post.author.toString() !== userId) {
      const actor = await User.findById(userId).select('fullName');
      emitToUser(post.author.toString(), 'notification:reaction', {
        postId,
        userId,
        type,
      });
      await notificationService.notify({
        recipientId: post.author.toString(),
        actorId: userId,
        type: 'reaction',
        title: 'New reaction',
        body: `${actor?.fullName ?? 'Someone'} reacted (${type}) to your post`,
        link: '/',
      });
    }

    return { myReaction: type, reactionsCount: post.reactionsCount };
  }

  async getComments(
    postId: string,
    pageInput?: unknown,
    limitInput?: unknown
  ): Promise<{ comments: unknown[]; meta: PaginationMeta }> {
    const { page, limit, skip } = parsePagination(pageInput, limitInput);
    const filter = { post: postId };

    const [comments, total] = await Promise.all([
      Comment.find(filter)
        .populate('author', 'fullName username avatar isVerified')
        .sort({ createdAt: 1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Comment.countDocuments(filter),
    ]);

    return { comments, meta: buildPaginationMeta(total, page, limit) };
  }

  async addComment(
    postId: string,
    userId: string,
    content: string,
    parentComment?: string
  ): Promise<unknown> {
    const post = await Post.findById(postId);
    if (!post) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Post not found');
    }

    const comment = await Comment.create({
      post: postId,
      author: userId,
      parentComment: parentComment ? new Types.ObjectId(parentComment) : undefined,
      content,
    });

    post.commentsCount += 1;
    await post.save();

    if (post.author.toString() !== userId) {
      const actor = await User.findById(userId).select('fullName');
      emitToUser(post.author.toString(), 'notification:comment', {
        postId,
        userId,
      });
      await notificationService.notify({
        recipientId: post.author.toString(),
        actorId: userId,
        type: 'comment',
        title: 'New comment',
        body: `${actor?.fullName ?? 'Someone'} commented: "${content.slice(0, 60)}"`,
        link: '/',
      });
    }

    return Comment.findById(comment._id)
      .populate('author', 'fullName username avatar isVerified')
      .lean();
  }

  async deleteComment(postId: string, commentId: string, userId: string): Promise<void> {
    const comment = await Comment.findOne({ _id: commentId, post: postId });
    if (!comment) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Comment not found');
    }
    if (comment.author.toString() !== userId) {
      throw new ApiError(HTTP_STATUS.FORBIDDEN, 'You can only delete your own comments');
    }

    await comment.deleteOne();
    await Post.findByIdAndUpdate(postId, { $inc: { commentsCount: -1 } });
  }

  async enrichPostsExternal(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    posts: Array<any>,
    viewerId?: string
  ): Promise<EnrichedPost[]> {
    return this.enrichPosts(posts, viewerId);
  }

  private async enrichPosts(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    posts: Array<any>,
    viewerId?: string
  ): Promise<EnrichedPost[]> {
    if (posts.length === 0) return [];

    const postIds = posts.map((p) => p._id);

    const [summaryRows, viewerReactions, viewerBookmarks] = await Promise.all([
      Reaction.aggregate<{ _id: { post: Types.ObjectId; type: ReactionType }; count: number }>([
        { $match: { post: { $in: postIds } } },
        { $group: { _id: { post: '$post', type: '$type' }, count: { $sum: 1 } } },
      ]),
      viewerId
        ? Reaction.find({ post: { $in: postIds }, user: viewerId }).select('post type').lean()
        : Promise.resolve([]),
      viewerId
        ? Bookmark.find({ post: { $in: postIds }, user: viewerId }).select('post').lean()
        : Promise.resolve([]),
    ]);

    const summaryMap = new Map<string, Partial<Record<ReactionType, number>>>();
    for (const row of summaryRows) {
      const key = row._id.post.toString();
      const current = summaryMap.get(key) ?? {};
      current[row._id.type] = row.count;
      summaryMap.set(key, current);
    }

    const viewerMap = new Map<string, ReactionType>();
    for (const r of viewerReactions) {
      viewerMap.set(r.post.toString(), r.type);
    }

    const bookmarkSet = new Set(viewerBookmarks.map((b) => b.post.toString()));

    return posts.map((p) => {
      const id = p._id.toString();
      return {
        ...p,
        myReaction: viewerMap.get(id) ?? null,
        isBookmarked: bookmarkSet.has(id),
        reactionSummary: summaryMap.get(id) ?? {},
      };
    });
  }
}

export const postService = new PostService();
