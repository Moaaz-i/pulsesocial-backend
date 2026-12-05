import { Bookmark, Post } from '../models';
import { HTTP_STATUS } from '../constants';
import { ApiError } from '../utils';

class BookmarkService {
  async toggleBookmark(userId: string, postId: string, collectionName = 'Saved') {
    const postExists = await Post.exists({ _id: postId });
    if (!postExists) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Post not found');
    }

    const existing = await Bookmark.findOne({ user: userId, post: postId });
    if (existing) {
      await existing.deleteOne();
      return { bookmarked: false };
    }

    await Bookmark.create({ user: userId, post: postId, collectionName });
    return { bookmarked: true, collectionName };
  }

  async getMyBookmarks(userId: string, collectionName?: string) {
    const filter: Record<string, unknown> = { user: userId };
    if (collectionName && collectionName !== 'All') {
      filter.collectionName = collectionName;
    }

    const docs = await Bookmark.find(filter)
      .populate({
        path: 'post',
        populate: { path: 'author', select: 'fullName username avatar isVerified visibility' },
      })
      .sort({ createdAt: -1 })
      .lean();

    const collections = await Bookmark.distinct('collectionName', { user: userId });

    return {
      bookmarks: docs.filter((d) => Boolean(d.post)),
      collections: ['All', ...collections],
    };
  }
}

export const bookmarkService = new BookmarkService();
