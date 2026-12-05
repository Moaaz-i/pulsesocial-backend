import { Router } from 'express';
import { userController } from '../controllers';
import { authenticate, optionalAuth, uploadSingleImage, validate } from '../middleware';
import {
  paginationQuerySchema,
  searchUsersSchema,
  updateProfileSchema,
  updateSettingsSchema,
  userIdParamSchema,
  usernameParamSchema,
} from '../validators';

const router = Router();

// Authenticated user's own profile & settings
router.get('/me', authenticate, userController.getMyProfile);
router.get('/me/export', authenticate, userController.exportMyData);
router.post('/me/deactivate', authenticate, userController.deactivateAccount);
router.delete('/me', authenticate, userController.deleteAccount);
router.patch('/me', authenticate, validate(updateProfileSchema), userController.updateMyProfile);
router.patch(
  '/me/avatar',
  authenticate,
  uploadSingleImage('image'),
  userController.uploadAvatar
);
router.delete('/me/avatar', authenticate, userController.removeAvatar);
router.patch(
  '/me/cover',
  authenticate,
  uploadSingleImage('image'),
  userController.uploadCoverImage
);
router.delete('/me/cover', authenticate, userController.removeCoverImage);
router.patch(
  '/me/settings',
  authenticate,
  validate(updateSettingsSchema),
  userController.updateMySettings
);

// Search & Suggestions
router.get('/search', optionalAuth, validate(searchUsersSchema), userController.searchUsers);
router.get(
  '/suggestions',
  authenticate,
  validate(paginationQuerySchema),
  userController.getUserSuggestions
);

// Pending follow requests (for private accounts)
router.get(
  '/follow-requests',
  authenticate,
  validate(paginationQuerySchema),
  userController.getPendingFollowRequests
);
router.post(
  '/follow-requests/:userId/accept',
  authenticate,
  validate(userIdParamSchema),
  userController.acceptFollowRequest
);
router.post(
  '/follow-requests/:userId/reject',
  authenticate,
  validate(userIdParamSchema),
  userController.rejectFollowRequest
);

// Follow / Unfollow & Lists
router.post(
  '/:userId/follow',
  authenticate,
  validate(userIdParamSchema),
  userController.followUser
);
router.delete(
  '/:userId/follow',
  authenticate,
  validate(userIdParamSchema),
  userController.unfollowUser
);
router.get(
  '/:userId/followers',
  optionalAuth,
  validate(userIdParamSchema),
  validate(paginationQuerySchema),
  userController.getFollowers
);
router.get(
  '/:userId/following',
  optionalAuth,
  validate(userIdParamSchema),
  validate(paginationQuerySchema),
  userController.getFollowing
);

// Public / Private profile lookup by username or userId
router.get(
  '/:username',
  optionalAuth,
  validate(usernameParamSchema),
  userController.getUserProfile
);

export default router;
