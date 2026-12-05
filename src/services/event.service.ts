import { Types } from 'mongoose';
import { HTTP_STATUS } from '../constants';
import { Event } from '../models';
import { ApiError } from '../utils';

class EventService {
  async listEvents(viewerId?: string) {
    const events = await Event.find()
      .populate('organizer', 'fullName username avatar isVerified')
      .populate('community', 'name')
      .sort({ startAt: 1 })
      .limit(50)
      .lean();

    return events.map((ev) => ({
      ...ev,
      attendeesCount: ev.attendees.length,
      isAttending: viewerId
        ? ev.attendees.some((id) => id.toString() === viewerId)
        : false,
    }));
  }

  async createEvent(params: {
    organizerId: string;
    title: string;
    description?: string;
    communityId?: string;
    startAt: Date;
    endAt?: Date;
    location?: string;
    isOnline?: boolean;
    isLiveStream?: boolean;
  }) {
    const created = await Event.create({
      organizer: params.organizerId,
      title: params.title,
      description: params.description ?? '',
      community: params.communityId ? new Types.ObjectId(params.communityId) : undefined,
      startAt: params.startAt,
      endAt: params.endAt,
      location: params.location ?? 'Online',
      isOnline: params.isOnline ?? true,
      isLiveStream: Boolean(params.isLiveStream),
      attendees: [params.organizerId],
    });

    return Event.findById(created._id)
      .populate('organizer', 'fullName username avatar isVerified')
      .populate('community', 'name')
      .lean();
  }

  async toggleRsvp(eventId: string, userId: string) {
    const event = await Event.findById(eventId);
    if (!event) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Event not found');
    }

    const idx = event.attendees.findIndex((id) => id.toString() === userId);
    let attending = false;
    if (idx >= 0) {
      event.attendees.splice(idx, 1);
      attending = false;
    } else {
      event.attendees.push(new Types.ObjectId(userId));
      attending = true;
    }
    await event.save();

    return { attending, attendeesCount: event.attendees.length };
  }

  async deleteEvent(eventId: string, userId: string): Promise<void> {
    const event = await Event.findById(eventId);
    if (!event) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Event not found');
    }
    if (event.organizer.toString() !== userId) {
      throw new ApiError(HTTP_STATUS.FORBIDDEN, 'Only the organizer can delete this event');
    }
    await event.deleteOne();
  }
}

export const eventService = new EventService();
