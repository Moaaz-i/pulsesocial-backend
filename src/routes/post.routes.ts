import { Router } from 'express';
import { postController } from '../controllers';
import { authenticate, optionalAuth, uploadSingleMedia, validate } from '../middleware';
import {
  commentIdParamSchema,
  paginationQuerySchema,
  postIdParamSchema,
  reactPostSchema,
  userIdParamSchema,
} from '../validators';

const router = Router();

router.get('/', optionalAuth, validate(paginationQuerySchema), postController.getFeed);
router.get('/videos', optionalAuth, validate(paginationQuerySchema), postController.getVideoFeed);
router.get('/drafts', authenticate, postController.getDrafts);
router.get(
  '/user/:userId',
  optionalAuth,
  validate(userIdParamSchema),
  validate(paginationQuerySchema),
  postController.getUserPosts
);
router.post('/', authenticate, uploadSingleMedia('image', false), postController.createPost);
router.patch('/:postId', authenticate, validate(postIdParamSchema), postController.updatePost);
router.post('/:postId/pin', authenticate, validate(postIdParamSchema), postController.togglePinPost);
router.post('/:postId/vote', authenticate, validate(postIdParamSchema), postController.votePoll);
router.post('/:postId/repost', authenticate, validate(postIdParamSchema), postController.repostPost);
router.delete('/:postId', authenticate, validate(postIdParamSchema), postController.deletePost);

router.post(
  '/:postId/react',
  authenticate,
  validate(reactPostSchema),
  postController.toggleReaction
);

router.get(
  '/:postId/comments',
  optionalAuth,
  validate(postIdParamSchema),
  validate(paginationQuerySchema),
  postController.getComments
);
router.post('/:postId/comments', authenticate, validate(postIdParamSchema), postController.addComment);
router.delete(
  '/:postId/comments/:commentId',
  authenticate,
  validate(commentIdParamSchema),
  postController.deleteComment
);

export default router;
