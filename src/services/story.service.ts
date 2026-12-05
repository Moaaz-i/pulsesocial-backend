import { Types } from 'mongoose';
import { FollowStatus, HTTP_STATUS } from '../constants';
import { deleteLocalUploadIfExists } from '../middleware';
import { Follow, Story, type StoryType } from '../models';
import { ApiError } from '../utils';
import { safetyService } from './safety.service';

class StoryService {
  async getStoriesFeed(viewerId?: string) {
    const now = new Date();
    let filter: Record<string, unknown> = {
      expiresAt: { $gt: now },
      visibility: 'public',
    };

    if (viewerId) {
      const [excludedIds, followingDocs] = await Promise.all([
        safetyService.getExcludedUserIds(viewerId),
        Follow.find({ follower: viewerId, status: FollowStatus.ACCEPTED }).select('following'),
      ]);
      const followingIds = followingDocs.map((f) => f.following);

      filter = {
        expiresAt: { $gt: now },
        author: { $nin: excludedIds },
        $or: [
          { author: new Types.ObjectId(viewerId) },
          { author: { $in: followingIds } },
          { visibility: 'public' },
        ],
      };
    }

    const stories = await Story.find(filter)
      .populate('author', 'fullName username avatar isVerified')
      .sort({ createdAt: -1 })
      .lean();

    // Group by author
    const grouped = new Map<string, { author: unknown; stories: unknown[] }>();
    for (const s of stories) {
      const authorObj = s.author as unknown as { _id: Types.ObjectId };
      if (!authorObj) continue;
      const key = authorObj._id.toString();
      if (!grouped.has(key)) {
        grouped.set(key, { author: s.author, stories: [] });
      }
      grouped.get(key)!.stories.push(s);
    }

    return Array.from(grouped.values());
  }

  async createStory(params: {
    authorId: string;
    type: StoryType;
    content?: string;
    mediaUrl?: string;
    backgroundColor?: string;
    visibility?: 'public' | 'followers';
    isHighlight?: boolean;
    highlightTitle?: string;
  }) {
    const story = await Story.create({
      author: params.authorId,
      type: params.type,
      content: params.content ?? '',
      mediaUrl: params.mediaUrl ?? '',
      backgroundColor: params.backgroundColor ?? '#4f46e5',
      visibility: params.visibility ?? 'public',
      isHighlight: Boolean(params.isHighlight),
      highlightTitle: params.highlightTitle ?? '',
    });

    return Story.findById(story._id)
      .populate('author', 'fullName username avatar isVerified')
      .lean();
  }

  async markViewed(storyId: string, viewerId: string): Promise<void> {
    await Story.findByIdAndUpdate(storyId, {
      $addToSet: { viewers: viewerId },
    });
  }

  async reactToStory(storyId: string, userId: string, emoji: string) {
    const story = await Story.findById(storyId);
    if (!story) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Story not found');
    }

    const existing = story.reactions.find((r) => r.user.toString() === userId);
    if (existing) {
      existing.emoji = emoji;
    } else {
      story.reactions.push({ user: new Types.ObjectId(userId), emoji });
    }
    await story.save();
    return story;
  }

  async deleteStory(storyId: string, userId: string): Promise<void> {
    const story = await Story.findById(storyId);
    if (!story) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Story not found');
    }
    if (story.author.toString() !== userId) {
      throw new ApiError(HTTP_STATUS.FORBIDDEN, 'You can only delete your own stories');
    }
    if (story.mediaUrl) {
      await deleteLocalUploadIfExists(story.mediaUrl);
    }
    await story.deleteOne();
  }
}

export const storyService = new StoryService();
