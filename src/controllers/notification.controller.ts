import type { Request, Response } from 'express';
import { HTTP_STATUS, MESSAGES } from '../constants';
import { notificationService } from '../services';
import { ApiError, ApiResponse, asyncHandler } from '../utils';
import type { UpdateNotificationPrefsInput } from '../validators';

function requireUserId(req: Request): string {
  if (!req.user) {
    throw new ApiError(HTTP_STATUS.UNAUTHORIZED, MESSAGES.AUTH.UNAUTHORIZED);
  }
  return req.user.userId;
}

function getParam(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? '' : value ?? '';
}

export const getNotifications = asyncHandler(async (req: Request, res: Response) => {
  const userId = requireUserId(req);
  const { notifications, unreadCount, meta } = await notificationService.getNotifications(
    userId,
    req.query.page,
    req.query.limit
  );

  return ApiResponse.ok(
    res,
    'Notifications fetched',
    { notifications, unreadCount },
    { pagination: meta }
  );
});

export const markAsRead = asyncHandler(async (req: Request, res: Response) => {
  const userId = requireUserId(req);
  await notificationService.markAsRead(userId, getParam(req.params.id));
  return ApiResponse.ok(res, 'Notification marked as read');
});

export const markAllAsRead = asyncHandler(async (req: Request, res: Response) => {
  const userId = requireUserId(req);
  await notificationService.markAllAsRead(userId);
  return ApiResponse.ok(res, 'All notifications marked as read');
});

export const deleteNotification = asyncHandler(async (req: Request, res: Response) => {
  const userId = requireUserId(req);
  await notificationService.deleteNotification(userId, getParam(req.params.id));
  return ApiResponse.ok(res, 'Notification deleted');
});

export const updatePreferences = asyncHandler(async (req: Request, res: Response) => {
  const userId = requireUserId(req);
  const input = req.body as UpdateNotificationPrefsInput;
  const user = await notificationService.updatePreferences(userId, input);
  return ApiResponse.ok(res, 'Notification preferences updated', { user });
});
