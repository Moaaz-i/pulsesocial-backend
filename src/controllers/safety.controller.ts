import type { Request, Response } from 'express';
import { HTTP_STATUS, MESSAGES, UserRole } from '../constants';
import { type ReportStatus, type ReportTargetType } from '../models';
import { safetyService } from '../services';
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

export const blockUser = asyncHandler(async (req: Request, res: Response) => {
  await safetyService.blockUser(requireUserId(req), getParam(req.params.userId));
  return ApiResponse.ok(res, 'User blocked');
});

export const unblockUser = asyncHandler(async (req: Request, res: Response) => {
  await safetyService.unblockUser(requireUserId(req), getParam(req.params.userId));
  return ApiResponse.ok(res, 'User unblocked');
});

export const getBlockedUsers = asyncHandler(async (req: Request, res: Response) => {
  const users = await safetyService.getBlockedUsers(requireUserId(req));
  return ApiResponse.ok(res, 'Blocked users fetched', { users });
});

export const muteUser = asyncHandler(async (req: Request, res: Response) => {
  await safetyService.muteUser(requireUserId(req), getParam(req.params.userId));
  return ApiResponse.ok(res, 'User muted');
});

export const unmuteUser = asyncHandler(async (req: Request, res: Response) => {
  await safetyService.unmuteUser(requireUserId(req), getParam(req.params.userId));
  return ApiResponse.ok(res, 'User unmuted');
});

export const getMutedUsers = asyncHandler(async (req: Request, res: Response) => {
  const users = await safetyService.getMutedUsers(requireUserId(req));
  return ApiResponse.ok(res, 'Muted users fetched', { users });
});

export const createReport = asyncHandler(async (req: Request, res: Response) => {
  const reporterId = requireUserId(req);
  const { targetType, targetId, reason, details } = req.body as {
    targetType: ReportTargetType;
    targetId: string;
    reason: string;
    details?: string;
  };
  if (!targetType || !targetId || !reason) {
    throw new ApiError(HTTP_STATUS.BAD_REQUEST, 'targetType, targetId, and reason are required');
  }
  const report = await safetyService.createReport({
    reporterId,
    targetType,
    targetId,
    reason,
    details,
  });
  return ApiResponse.created(res, 'Report submitted for moderation review', { report });
});

export const getModerationQueue = asyncHandler(async (req: Request, res: Response) => {
  if (req.user?.role !== UserRole.ADMIN) {
    throw new ApiError(HTTP_STATUS.FORBIDDEN, 'Admin access required');
  }
  const status = req.query.status as ReportStatus | undefined;
  const reports = await safetyService.getModerationQueue(status);
  return ApiResponse.ok(res, 'Moderation queue fetched', { reports });
});

export const reviewReport = asyncHandler(async (req: Request, res: Response) => {
  if (req.user?.role !== UserRole.ADMIN) {
    throw new ApiError(HTTP_STATUS.FORBIDDEN, 'Admin access required');
  }
  const { status, moderatorNote } = req.body as {
    status: ReportStatus;
    moderatorNote?: string;
  };
  const report = await safetyService.reviewReport(
    getParam(req.params.reportId),
    req.user.userId,
    status,
    moderatorNote
  );
  return ApiResponse.ok(res, 'Report updated', { report });
});
