import { Types } from 'mongoose';
import { FollowStatus, ProfileVisibility } from '../constants';
import {
  Bookmark,
  Comment,
  Conversation,
  Follow,
  Post,
  Reaction,
  User,
} from '../models';
import { buildPaginationMeta, parsePagination } from '../utils';
import { getMediaInfrastructureStatus } from './media.service';
import { postService } from './post.service';
import { safetyService } from './safety.service';

export type FeedMode = 'personalized' | 'following' | 'latest' | 'discover';

class IntelligenceService {
  async getRankedFeed(
    viewerId: string | undefined,
    mode: FeedMode = 'personalized',
    pageInput?: unknown,
    limitInput?: unknown
  ) {
    const { page, limit, skip } = parsePagination(pageInput, limitInput);

    let excludedIds: Types.ObjectId[] = [];
    let followingIds: Types.ObjectId[] = [];
    let userInterests: string[] = [];

    if (viewerId) {
      const [excluded, followingDocs, viewer] = await Promise.all([
        safetyService.getExcludedUserIds(viewerId),
        Follow.find({ follower: viewerId, status: FollowStatus.ACCEPTED }).select('following'),
        User.findById(viewerId).select('interests').lean(),
      ]);
      excludedIds = excluded;
      followingIds = followingDocs.map((f) => f.following);
      userInterests = (viewer?.interests ?? []).map((i) => i.toLowerCase());
    }

    const publicUsers = await User.find({
      visibility: ProfileVisibility.PUBLIC,
      isActive: true,
    }).select('_id');
    const publicUserIds = publicUsers.map((u) => u._id);

    let filter: Record<string, unknown> = {
      status: 'published',
      author: { $nin: excludedIds },
    };

    if (mode === 'following' && viewerId) {
      filter = {
        ...filter,
        $or: [
          { author: new Types.ObjectId(viewerId) },
          { author: { $in: followingIds } },
        ],
      };
    } else if (viewerId) {
      filter = {
        ...filter,
        $or: [
          { author: new Types.ObjectId(viewerId) },
          { author: { $in: followingIds } },
          { visibility: 'public', author: { $in: publicUserIds } },
        ],
      };
    } else {
      filter = {
        ...filter,
        visibility: 'public',
        author: { $in: publicUserIds },
      };
    }

    if (mode === 'latest' || mode === 'following') {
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

      const enriched = await postService.enrichPostsExternal(posts, viewerId);
      return {
        posts: enriched.map((p) => ({
          ...p,
          rankingReason: mode === 'following' ? 'Following' : 'Latest',
        })),
        meta: buildPaginationMeta(total, page, limit),
      };
    }

    // Deterministic Explainable Ranking for 'personalized' and 'discover'
    const candidates = await Post.find(filter)
      .populate('author', 'fullName username avatar visibility isVerified')
      .populate({
        path: 'repostOf',
        populate: { path: 'author', select: 'fullName username avatar isVerified' },
      })
      .sort({ createdAt: -1 })
      .limit(120)
      .lean();

    const followingSet = new Set(followingIds.map((id) => id.toString()));
    const now = Date.now();

    const scored = candidates.map((post) => {
      const authorObj = post.author as unknown as { _id: Types.ObjectId };
      const authorId = authorObj?._id?.toString() ?? '';
      const ageHours = Math.max(0.5, (now - new Date(post.createdAt).getTime()) / 3600000);

      let score = 0;
      let reason = 'Trending';

      const isFollowingAuthor = followingSet.has(authorId);
      if (isFollowingAuthor && mode === 'personalized') {
        score += 4.5;
        reason = 'Following';
      }

      const matchedTag = (post.hashtags ?? []).find((t) =>
        userInterests.includes(t.toLowerCase())
      );
      if (matchedTag) {
        score += 3.5;
        reason = `Matches #${matchedTag}`;
      }

      // Engagement quality: comments & reposts carry higher signal than raw reactions
      const engagement =
        (post.reactionsCount ?? 0) * 1.0 +
        (post.commentsCount ?? 0) * 2.2 +
        (post.repostsCount ?? 0) * 2.5;
      score += Math.log1p(engagement) * 1.8;

      // Recency decay
      score += 8 / Math.pow(ageHours + 2, 0.75);

      if (mode === 'discover' && isFollowingAuthor) {
        score -= 2.0; // Encourage discovering new creators
      }

      return { post, score, reason };
    });

    scored.sort((a, b) => b.score - a.score);

    // Diversity pass: avoid 3+ consecutive posts from the exact same author
    const diversified: typeof scored = [];
    const deferred: typeof scored = [];
    for (const item of scored) {
      const authorId =
        (item.post.author as unknown as { _id: Types.ObjectId })?._id?.toString() ?? '';
      const last1 =
        (diversified[diversified.length - 1]?.post.author as unknown as { _id: Types.ObjectId })
          ?._id?.toString() ?? '';
      const last2 =
        (diversified[diversified.length - 2]?.post.author as unknown as { _id: Types.ObjectId })
          ?._id?.toString() ?? '';

      if (authorId && authorId === last1 && authorId === last2) {
        deferred.push(item);
      } else {
        diversified.push(item);
      }
    }
    const finalOrdered = [...diversified, ...deferred];
    const paged = finalOrdered.slice(skip, skip + limit);

    const enriched = await postService.enrichPostsExternal(
      paged.map((x) => x.post),
      viewerId
    );

    return {
      posts: enriched.map((p, idx) => ({
        ...p,
        rankingReason: paged[idx]?.reason ?? 'Recommended',
      })),
      meta: buildPaginationMeta(finalOrdered.length, page, limit),
    };
  }

  async globalDiscovery(query: string, viewerId?: string) {
    const excludedIds = viewerId
      ? await safetyService.getExcludedUserIds(viewerId)
      : [];

    const escaped = query.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = escaped ? new RegExp(escaped, 'i') : null;

    const [people, posts, videos, communities, trendingTags] = await Promise.all([
      User.find({
        isActive: true,
        _id: { $nin: excludedIds },
        ...(regex ? { $or: [{ fullName: regex }, { username: regex }, { bio: regex }] } : {}),
      })
        .select('fullName username avatar bio visibility isVerified followersCount')
        .sort({ followersCount: -1 })
        .limit(12)
        .lean(),
      Post.find({
        status: 'published',
        visibility: 'public',
        author: { $nin: excludedIds },
        ...(regex ? { $or: [{ content: regex }, { hashtags: regex }] } : {}),
      })
        .populate('author', 'fullName username avatar isVerified')
        .sort({ reactionsCount: -1, createdAt: -1 })
        .limit(15)
        .lean(),
      Post.find({
        status: 'published',
        visibility: 'public',
        postType: 'video',
        author: { $nin: excludedIds },
        ...(regex ? { $or: [{ content: regex }, { hashtags: regex }] } : {}),
      })
        .populate('author', 'fullName username avatar isVerified')
        .sort({ createdAt: -1 })
        .limit(12)
        .lean(),
      Conversation.find({
        type: 'group',
        isPublicGroup: true,
        ...(regex ? { $or: [{ name: regex }, { description: regex }] } : {}),
      })
        .populate('participants', 'fullName username avatar')
        .sort({ lastMessageAt: -1 })
        .limit(12)
        .lean(),
      Post.aggregate<{ _id: string; count: number }>([
        { $match: { status: 'published', visibility: 'public' } },
        { $unwind: '$hashtags' },
        { $group: { _id: '$hashtags', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 12 },
      ]),
    ]);

    const enrichedPosts = await postService.enrichPostsExternal(posts, viewerId);
    const enrichedVideos = await postService.enrichPostsExternal(videos, viewerId);

    return {
      people,
      posts: enrichedPosts,
      videos: enrichedVideos,
      communities,
      trendingHashtags: trendingTags.map((t) => ({ tag: t._id, count: t.count })),
    };
  }

  async getCreatorAnalytics(userId: string) {
    const [user, myPosts, drafts, bookmarksCount] = await Promise.all([
      User.findById(userId)
        .select('fullName username followersCount followingCount accountType isVerified')
        .lean(),
      Post.find({ author: userId, status: 'published' })
        .sort({ reactionsCount: -1, commentsCount: -1 })
        .lean(),
      Post.find({ author: userId, status: { $in: ['draft', 'scheduled'] } })
        .sort({ updatedAt: -1 })
        .lean(),
      Bookmark.countDocuments({ user: userId }),
    ]);

    const postIds = myPosts.map((p) => p._id);
    const [totalComments, totalReactions] = await Promise.all([
      Comment.countDocuments({ post: { $in: postIds } }),
      Reaction.countDocuments({ post: { $in: postIds } }),
    ]);

    const totalViews = myPosts.reduce((acc, p) => acc + (p.viewsCount ?? 0), 0);
    const totalReposts = myPosts.reduce((acc, p) => acc + (p.repostsCount ?? 0), 0);

    return {
      overview: {
        followersCount: user?.followersCount ?? 0,
        followingCount: user?.followingCount ?? 0,
        publishedPostsCount: myPosts.length,
        draftsCount: drafts.length,
        totalViews,
        totalReactions,
        totalComments,
        totalReposts,
        bookmarksCount,
      },
      topPosts: myPosts.slice(0, 5),
      drafts,
      monetization: {
        stripeConfigured: Boolean(process.env.STRIPE_SECRET_KEY),
        payoutsEnabled: false,
        note: 'Connect STRIPE_SECRET_KEY in environment to enable creator subscriptions and payouts.',
      },
      mediaInfrastructure: getMediaInfrastructureStatus(),
    };
  }
}

export const intelligenceService = new IntelligenceService();
