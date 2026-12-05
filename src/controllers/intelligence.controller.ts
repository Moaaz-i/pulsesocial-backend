import type { Request, Response } from 'express';
import { HTTP_STATUS, MESSAGES } from '../constants';
import { type FeedMode, intelligenceService } from '../services';
import { ApiError, ApiResponse, asyncHandler } from '../utils';

function requireUserId(req: Request): string {
  if (!req.user) {
    throw new ApiError(HTTP_STATUS.UNAUTHORIZED, MESSAGES.AUTH.UNAUTHORIZED);
  }
  return req.user.userId;
}

export const getRankedFeed = asyncHandler(async (req: Request, res: Response) => {
  const modeParam = (req.query.mode as string | undefined) ?? 'personalized';
  const allowedModes: FeedMode[] = ['personalized', 'following', 'latest', 'discover'];
  const mode: FeedMode = allowedModes.includes(modeParam as FeedMode)
    ? (modeParam as FeedMode)
    : 'personalized';

  const { posts, meta } = await intelligenceService.getRankedFeed(
    req.user?.userId,
    mode,
    req.query.page,
    req.query.limit
  );

  return ApiResponse.ok(
    res,
    'Ranked feed fetched',
    { posts, mode },
    { pagination: meta }
  );
});

export const globalDiscovery = asyncHandler(async (req: Request, res: Response) => {
  const q = String(req.query.q ?? '');
  const result = await intelligenceService.globalDiscovery(q, req.user?.userId);
  return ApiResponse.ok(res, 'Discovery fetched', result);
});

export const getCreatorAnalytics = asyncHandler(async (req: Request, res: Response) => {
  const analytics = await intelligenceService.getCreatorAnalytics(requireUserId(req));
  return ApiResponse.ok(res, 'Creator analytics fetched', analytics);
});
