import type { Request, Response } from 'express';
import { HTTP_STATUS, MESSAGES } from '../constants';
import { persistValidatedImage } from '../middleware';
import { followService, userService } from '../services';
import { ApiError, ApiResponse, asyncHandler } from '../utils';
import type { UpdateProfileInput, UpdateSettingsInput } from '../validators';

function requireUserId(req: Request): string {
  if (!req.user) {
    throw new ApiError(HTTP_STATUS.UNAUTHORIZED, MESSAGES.AUTH.UNAUTHORIZED);
  }
  return req.user.userId;
}

function getParam(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? '' : value ?? '';
}

export const getMyProfile = asyncHandler(async (req: Request, res: Response) => {
  const userId = requireUserId(req);
  const user = await userService.getMyProfile(userId);

  return ApiResponse.ok(res, MESSAGES.USER.PROFILE_FETCHED, { user });
});

export const getUserProfile = asyncHandler(async (req: Request, res: Response) => {
  const identifier = getParam(req.params.username ?? req.params.userId);
  const profile = await userService.getUserProfile(identifier, req.user?.userId);

  return ApiResponse.ok(res, MESSAGES.USER.PROFILE_FETCHED, profile);
});

export const updateMyProfile = asyncHandler(async (req: Request, res: Response) => {
  const userId = requireUserId(req);
  const input = req.body as UpdateProfileInput;
  const user = await userService.updateProfile(userId, input);

  return ApiResponse.ok(res, MESSAGES.USER.PROFILE_UPDATED, { user });
});

export const uploadAvatar = asyncHandler(async (req: Request, res: Response) => {
  const userId = requireUserId(req);
  if (!req.file) {
    throw new ApiError(HTTP_STATUS.BAD_REQUEST, 'Image file is required');
  }

  const relativePath = await persistValidatedImage(req.file, 'avatars');
  const fullUrl = `${req.protocol}://${req.get('host')}${relativePath}`;
  const user = await userService.updateProfileImage(userId, 'avatar', fullUrl);

  return ApiResponse.ok(res, 'Avatar updated successfully.', { user });
});

export const uploadCoverImage = asyncHandler(async (req: Request, res: Response) => {
  const userId = requireUserId(req);
  if (!req.file) {
    throw new ApiError(HTTP_STATUS.BAD_REQUEST, 'Image file is required');
  }

  const relativePath = await persistValidatedImage(req.file, 'covers');
  const fullUrl = `${req.protocol}://${req.get('host')}${relativePath}`;
  const user = await userService.updateProfileImage(userId, 'coverImage', fullUrl);

  return ApiResponse.ok(res, 'Cover image updated successfully.', { user });
});

export const removeAvatar = asyncHandler(async (req: Request, res: Response) => {
  const userId = requireUserId(req);
  const user = await userService.updateProfileImage(userId, 'avatar', '');
  return ApiResponse.ok(res, 'Avatar removed successfully.', { user });
});

export const removeCoverImage = asyncHandler(async (req: Request, res: Response) => {
  const userId = requireUserId(req);
  const user = await userService.updateProfileImage(userId, 'coverImage', '');
  return ApiResponse.ok(res, 'Cover image removed successfully.', { user });
});

export const updateMySettings = asyncHandler(async (req: Request, res: Response) => {
  const userId = requireUserId(req);
  const input = req.body as UpdateSettingsInput;
  const user = await userService.updateSettings(userId, input);

  return ApiResponse.ok(res, MESSAGES.USER.SETTINGS_UPDATED, { user });
});

export const searchUsers = asyncHandler(async (req: Request, res: Response) => {
  const q = String(req.query.q ?? '');
  const { users, meta } = await userService.searchUsers(
    q,
    req.user?.userId,
    req.query.page,
    req.query.limit
  );

  return ApiResponse.ok(res, MESSAGES.USER.SEARCH_SUCCESS, { users }, { pagination: meta });
});

export const getUserSuggestions = asyncHandler(async (req: Request, res: Response) => {
  const userId = requireUserId(req);
  const { users, meta } = await userService.getSuggestions(
    userId,
    req.query.page,
    req.query.limit
  );

  return ApiResponse.ok(
    res,
    MESSAGES.USER.SUGGESTIONS_FETCHED,
    { users },
    { pagination: meta }
  );
});

export const followUser = asyncHandler(async (req: Request, res: Response) => {
  const followerId = requireUserId(req);
  const result = await followService.followUser(followerId, getParam(req.params.userId));

  return ApiResponse.ok(res, result.message, { status: result.status });
});

export const unfollowUser = asyncHandler(async (req: Request, res: Response) => {
  const followerId = requireUserId(req);
  await followService.unfollowUser(followerId, getParam(req.params.userId));

  return ApiResponse.ok(res, MESSAGES.USER.UNFOLLOWED);
});

export const acceptFollowRequest = asyncHandler(async (req: Request, res: Response) => {
  const ownerId = requireUserId(req);
  await followService.acceptFollowRequest(ownerId, getParam(req.params.userId));

  return ApiResponse.ok(res, MESSAGES.USER.REQUEST_ACCEPTED);
});

export const rejectFollowRequest = asyncHandler(async (req: Request, res: Response) => {
  const ownerId = requireUserId(req);
  await followService.rejectFollowRequest(ownerId, getParam(req.params.userId));

  return ApiResponse.ok(res, MESSAGES.USER.REQUEST_REJECTED);
});

export const getPendingFollowRequests = asyncHandler(async (req: Request, res: Response) => {
  const ownerId = requireUserId(req);
  const { requests, meta } = await followService.getPendingRequests(
    ownerId,
    req.query.page,
    req.query.limit
  );

  return ApiResponse.ok(
    res,
    MESSAGES.USER.REQUESTS_FETCHED,
    { requests },
    { pagination: meta }
  );
});

export const getFollowers = asyncHandler(async (req: Request, res: Response) => {
  const { users, meta } = await followService.getFollowers(
    getParam(req.params.userId),
    req.user?.userId,
    req.query.page,
    req.query.limit
  );

  return ApiResponse.ok(res, MESSAGES.USER.FOLLOWERS_FETCHED, { users }, { pagination: meta });
});

export const getFollowing = asyncHandler(async (req: Request, res: Response) => {
  const { users, meta } = await followService.getFollowing(
    getParam(req.params.userId),
    req.user?.userId,
    req.query.page,
    req.query.limit
  );

  return ApiResponse.ok(res, MESSAGES.USER.FOLLOWING_FETCHED, { users }, { pagination: meta });
});

export const exportMyData = asyncHandler(async (req: Request, res: Response) => {
  const data = await userService.exportMyData(requireUserId(req));
  return ApiResponse.ok(res, 'User data exported', data);
});

export const deactivateAccount = asyncHandler(async (req: Request, res: Response) => {
  await userService.deactivateAccount(requireUserId(req));
  return ApiResponse.ok(res, 'Account deactivated');
});

export const deleteAccount = asyncHandler(async (req: Request, res: Response) => {
  await userService.deleteAccount(requireUserId(req));
  return ApiResponse.ok(res, 'Account deleted permanently');
});
