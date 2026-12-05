import type { Request, Response } from 'express';
import { HTTP_STATUS, MESSAGES } from '../constants';
import { persistValidatedMedia } from '../middleware';
import { type StoryType } from '../models';
import { storyService } from '../services';
import { ApiError, ApiResponse, asyncHandler } from '../utils';

function requireUserId(req: Request): string {
  if (!req.user) {
    throw new ApiError(HTTP_STATUS.UNAUTHORIZED, MESSAGES.AUTH.UNAUTHORIZED);
  }
  return req.user.userId;
}

function getParam(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? '' : value ?? '';
}

export const getStoriesFeed = asyncHandler(async (req: Request, res: Response) => {
  const groups = await storyService.getStoriesFeed(req.user?.userId);
  return ApiResponse.ok(res, 'Stories fetched', { groups });
});

export const createStory = asyncHandler(async (req: Request, res: Response) => {
  const authorId = requireUserId(req);
  const { content, backgroundColor, visibility, isHighlight, highlightTitle } = req.body as {
    content?: string;
    backgroundColor?: string;
    visibility?: 'public' | 'followers';
    isHighlight?: string | boolean;
    highlightTitle?: string;
  };

  let mediaUrl = '';
  let type: StoryType = 'text';
  if (req.file) {
    const saved = await persistValidatedMedia(req.file, 'stories');
    mediaUrl = `${req.protocol}://${req.get('host')}${saved.path}`;
    type = saved.kind;
  } else if (!content?.trim()) {
    throw new ApiError(HTTP_STATUS.BAD_REQUEST, 'Story text or media is required');
  }

  const story = await storyService.createStory({
    authorId,
    type,
    content: content?.trim(),
    mediaUrl,
    backgroundColor,
    visibility,
    isHighlight: isHighlight === true || isHighlight === 'true',
    highlightTitle,
  });

  return ApiResponse.created(res, 'Story created', { story });
});

export const markViewed = asyncHandler(async (req: Request, res: Response) => {
  await storyService.markViewed(getParam(req.params.storyId), requireUserId(req));
  return ApiResponse.ok(res, 'Story marked viewed');
});

export const reactToStory = asyncHandler(async (req: Request, res: Response) => {
  const { emoji } = req.body as { emoji: string };
  if (!emoji) throw new ApiError(HTTP_STATUS.BAD_REQUEST, 'Emoji is required');
  await storyService.reactToStory(getParam(req.params.storyId), requireUserId(req), emoji);
  return ApiResponse.ok(res, 'Story reaction saved');
});

export const deleteStory = asyncHandler(async (req: Request, res: Response) => {
  await storyService.deleteStory(getParam(req.params.storyId), requireUserId(req));
  return ApiResponse.ok(res, 'Story deleted');
});
