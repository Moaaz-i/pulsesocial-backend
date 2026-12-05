import type { Request, Response } from 'express';
import { HTTP_STATUS, MESSAGES } from '../constants';
import { persistValidatedMedia } from '../middleware';
import { type PostStatus, type PostType, type PostVisibility } from '../models';
import { postService } from '../services';
import { ApiError, ApiResponse, asyncHandler } from '../utils';
import type { ReactPostInput } from '../validators';

function requireUserId(req: Request): string {
  if (!req.user) {
    throw new ApiError(HTTP_STATUS.UNAUTHORIZED, MESSAGES.AUTH.UNAUTHORIZED);
  }
  return req.user.userId;
}

function getParam(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? '' : value ?? '';
}

export const getFeed = asyncHandler(async (req: Request, res: Response) => {
  const { posts, meta } = await postService.getFeed(
    req.user?.userId,
    req.query.page,
    req.query.limit
  );
  return ApiResponse.ok(res, 'Feed fetched successfully', { posts }, { pagination: meta });
});

export const getVideoFeed = asyncHandler(async (req: Request, res: Response) => {
  const { posts, meta } = await postService.getVideoFeed(
    req.user?.userId,
    req.query.page,
    req.query.limit
  );
  return ApiResponse.ok(res, 'Videos fetched successfully', { posts }, { pagination: meta });
});

export const getDrafts = asyncHandler(async (req: Request, res: Response) => {
  const drafts = await postService.getDrafts(requireUserId(req));
  return ApiResponse.ok(res, 'Drafts fetched successfully', { drafts });
});

export const getUserPosts = asyncHandler(async (req: Request, res: Response) => {
  const { posts, meta } = await postService.getUserPosts(
    getParam(req.params.userId),
    req.user?.userId,
    req.query.page,
    req.query.limit
  );
  return ApiResponse.ok(res, 'User posts fetched successfully', { posts }, { pagination: meta });
});

export const createPost = asyncHandler(async (req: Request, res: Response) => {
  const userId = requireUserId(req);
  const {
    content,
    visibility,
    postType,
    locationTag,
    pollOptions,
    status,
    scheduledAt,
    repostOf,
  } = req.body as {
    content: string;
    visibility?: PostVisibility;
    postType?: PostType;
    locationTag?: string;
    pollOptions?: string | string[];
    status?: PostStatus;
    scheduledAt?: string;
    repostOf?: string;
  };

  if (!content || !content.trim()) {
    throw new ApiError(HTTP_STATUS.BAD_REQUEST, 'Post content is required');
  }

  let imageUrl = '';
  let videoUrl = '';
  if (req.file) {
    const saved = await persistValidatedMedia(req.file, 'posts');
    const fullUrl = `${req.protocol}://${req.get('host')}${saved.path}`;
    if (saved.kind === 'video') {
      videoUrl = fullUrl;
    } else {
      imageUrl = fullUrl;
    }
  }

  let parsedPollOptions: string[] | undefined;
  if (Array.isArray(pollOptions)) {
    parsedPollOptions = pollOptions.filter((o) => o.trim().length > 0);
  } else if (typeof pollOptions === 'string' && pollOptions.trim()) {
    try {
      const json = JSON.parse(pollOptions);
      if (Array.isArray(json)) parsedPollOptions = json;
    } catch {
      parsedPollOptions = pollOptions
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    }
  }

  const post = await postService.createPost(userId, content.trim(), visibility ?? 'public', imageUrl, {
    postType,
    videoUrl,
    locationTag,
    pollOptions: parsedPollOptions,
    status,
    scheduledAt: scheduledAt ? new Date(scheduledAt) : undefined,
    repostOf,
  });

  return ApiResponse.created(res, 'Post created successfully', { post });
});

export const updatePost = asyncHandler(async (req: Request, res: Response) => {
  const userId = requireUserId(req);
  const { content, status, visibility } = req.body as {
    content?: string;
    status?: PostStatus;
    visibility?: PostVisibility;
  };
  const post = await postService.updatePost(getParam(req.params.postId), userId, {
    content,
    status,
    visibility,
  });
  return ApiResponse.ok(res, 'Post updated successfully', { post });
});

export const togglePinPost = asyncHandler(async (req: Request, res: Response) => {
  const result = await postService.togglePinPost(
    getParam(req.params.postId),
    requireUserId(req)
  );
  return ApiResponse.ok(res, result.isPinned ? 'Post pinned' : 'Post unpinned', result);
});

export const votePoll = asyncHandler(async (req: Request, res: Response) => {
  const { optionIndex } = req.body as { optionIndex: number };
  const poll = await postService.votePoll(
    getParam(req.params.postId),
    requireUserId(req),
    Number(optionIndex)
  );
  return ApiResponse.ok(res, 'Vote recorded', { poll });
});

export const repostPost = asyncHandler(async (req: Request, res: Response) => {
  const userId = requireUserId(req);
  const { content } = (req.body ?? {}) as { content?: string };
  const post = await postService.createPost(
    userId,
    content?.trim() || 'Reposted',
    'public',
    '',
    { repostOf: getParam(req.params.postId) }
  );
  return ApiResponse.created(res, 'Reposted successfully', { post });
});

export const deletePost = asyncHandler(async (req: Request, res: Response) => {
  const userId = requireUserId(req);
  await postService.deletePost(getParam(req.params.postId), userId);
  return ApiResponse.ok(res, 'Post deleted successfully');
});

export const toggleReaction = asyncHandler(async (req: Request, res: Response) => {
  const userId = requireUserId(req);
  const { type } = req.body as ReactPostInput;
  const result = await postService.toggleReaction(getParam(req.params.postId), userId, type);
  return ApiResponse.ok(res, 'Reaction updated', result);
});

export const getComments = asyncHandler(async (req: Request, res: Response) => {
  const { comments, meta } = await postService.getComments(
    getParam(req.params.postId),
    req.query.page,
    req.query.limit
  );
  return ApiResponse.ok(res, 'Comments fetched successfully', { comments }, { pagination: meta });
});

export const addComment = asyncHandler(async (req: Request, res: Response) => {
  const userId = requireUserId(req);
  const { content, parentComment } = req.body as {
    content: string;
    parentComment?: string;
  };
  if (!content?.trim()) {
    throw new ApiError(HTTP_STATUS.BAD_REQUEST, 'Comment cannot be empty');
  }
  const comment = await postService.addComment(
    getParam(req.params.postId),
    userId,
    content.trim(),
    parentComment
  );
  return ApiResponse.created(res, 'Comment added', { comment });
});

export const deleteComment = asyncHandler(async (req: Request, res: Response) => {
  const userId = requireUserId(req);
  await postService.deleteComment(
    getParam(req.params.postId),
    getParam(req.params.commentId),
    userId
  );
  return ApiResponse.ok(res, 'Comment deleted');
});
