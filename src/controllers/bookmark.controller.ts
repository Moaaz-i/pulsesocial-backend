import type { Request, Response } from 'express';
import { HTTP_STATUS, MESSAGES } from '../constants';
import { bookmarkService } from '../services';
import { ApiError, ApiResponse, asyncHandler } from '../utils';

function requireUserId(req: Request): string {
  if (!req.user) {
    throw new ApiError(HTTP_STATUS.UNAUTHORIZED, MESSAGES.AUTH.UNAUTHORIZED);
  }
  return req.user.userId;
}

export const getMyBookmarks = asyncHandler(async (req: Request, res: Response) => {
  const collection = req.query.collection as string | undefined;
  const result = await bookmarkService.getMyBookmarks(requireUserId(req), collection);
  return ApiResponse.ok(res, 'Bookmarks fetched', result);
});

export const toggleBookmark = asyncHandler(async (req: Request, res: Response) => {
  const { collectionName } = (req.body ?? {}) as { collectionName?: string };
  const postId = Array.isArray(req.params.postId)
    ? req.params.postId[0]
    : req.params.postId;
  const result = await bookmarkService.toggleBookmark(
    requireUserId(req),
    postId,
    collectionName
  );
  return ApiResponse.ok(
    res,
    result.bookmarked ? 'Post saved to bookmarks' : 'Removed from bookmarks',
    result
  );
});
