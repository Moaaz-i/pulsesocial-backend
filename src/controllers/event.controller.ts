import type { Request, Response } from 'express';
import { HTTP_STATUS, MESSAGES } from '../constants';
import { eventService } from '../services';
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

export const listEvents = asyncHandler(async (req: Request, res: Response) => {
  const events = await eventService.listEvents(req.user?.userId);
  return ApiResponse.ok(res, 'Events fetched', { events });
});

export const createEvent = asyncHandler(async (req: Request, res: Response) => {
  const organizerId = requireUserId(req);
  const { title, description, communityId, startAt, endAt, location, isOnline, isLiveStream } =
    req.body as {
      title: string;
      description?: string;
      communityId?: string;
      startAt: string;
      endAt?: string;
      location?: string;
      isOnline?: boolean;
      isLiveStream?: boolean;
    };

  if (!title || !startAt) {
    throw new ApiError(HTTP_STATUS.BAD_REQUEST, 'Title and start date are required');
  }

  const event = await eventService.createEvent({
    organizerId,
    title,
    description,
    communityId,
    startAt: new Date(startAt),
    endAt: endAt ? new Date(endAt) : undefined,
    location,
    isOnline,
    isLiveStream,
  });

  return ApiResponse.created(res, 'Event created', { event });
});

export const toggleRsvp = asyncHandler(async (req: Request, res: Response) => {
  const result = await eventService.toggleRsvp(
    getParam(req.params.eventId),
    requireUserId(req)
  );
  return ApiResponse.ok(res, result.attending ? 'RSVP confirmed' : 'RSVP cancelled', result);
});

export const deleteEvent = asyncHandler(async (req: Request, res: Response) => {
  await eventService.deleteEvent(getParam(req.params.eventId), requireUserId(req));
  return ApiResponse.ok(res, 'Event deleted');
});
