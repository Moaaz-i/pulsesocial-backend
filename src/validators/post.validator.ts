import { z } from 'zod';
import { REACTION_TYPES } from '../models';

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

export const createPostSchema = z.object({
  body: z.object({
    content: z.string().trim().min(1, 'Post content is required').max(2000),
    visibility: z.enum(['public', 'followers']).default('public'),
  }),
});

export const reactPostSchema = z.object({
  params: z.object({
    postId: z.string().regex(objectIdRegex, 'Invalid post ID'),
  }),
  body: z.object({
    type: z.enum(REACTION_TYPES),
  }),
});

export const createCommentSchema = z.object({
  params: z.object({
    postId: z.string().regex(objectIdRegex, 'Invalid post ID'),
  }),
  body: z.object({
    content: z.string().trim().min(1, 'Comment cannot be empty').max(1000),
  }),
});

export const postIdParamSchema = z.object({
  params: z.object({
    postId: z.string().regex(objectIdRegex, 'Invalid post ID'),
  }),
});

export const commentIdParamSchema = z.object({
  params: z.object({
    postId: z.string().regex(objectIdRegex, 'Invalid post ID'),
    commentId: z.string().regex(objectIdRegex, 'Invalid comment ID'),
  }),
});

export type CreatePostInput = z.infer<typeof createPostSchema>['body'];
export type ReactPostInput = z.infer<typeof reactPostSchema>['body'];
export type CreateCommentInput = z.infer<typeof createCommentSchema>['body'];
