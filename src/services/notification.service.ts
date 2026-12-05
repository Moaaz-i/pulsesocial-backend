import { HTTP_STATUS } from '../constants';
import {
  Notification,
  type NotificationPreferences,
  type NotificationType,
  User,
} from '../models';
import { emitToUser } from '../sockets';
import { ApiError, buildPaginationMeta, type PaginationMeta, parsePagination } from '../utils';
import type { UpdateNotificationPrefsInput } from '../validators';

const PREF_KEY_MAP: Record<NotificationType, keyof NotificationPreferences> = {
  follow: 'follow',
  follow_request: 'followRequest',
  follow_accepted: 'follow',
  reaction: 'reaction',
  comment: 'comment',
  message: 'message',
  group_invite: 'groupInvite',
};

class NotificationService {
  async notify(params: {
    recipientId: string;
    actorId?: string;
    type: NotificationType;
    title: string;
    body: string;
    link: string;
  }): Promise<void> {
    if (params.actorId && params.recipientId === params.actorId) return;

    const recipient = await User.findById(params.recipientId).select(
      'notificationPreferences'
    );
    if (!recipient) return;

    const prefs = recipient.notificationPreferences;
    const prefKey = PREF_KEY_MAP[params.type];
    if (prefs && prefs[prefKey] === false) {
      return;
    }

    const notification = await Notification.create({
      recipient: params.recipientId,
      actor: params.actorId,
      type: params.type,
      title: params.title,
      body: params.body,
      link: params.link,
    });

    const populated = await Notification.findById(notification._id)
      .populate('actor', 'fullName username avatar')
      .lean();

    emitToUser(params.recipientId, 'notification:new', {
      notification: populated,
      preferences: prefs,
    });
  }

  async getNotifications(
    userId: string,
    pageInput?: unknown,
    limitInput?: unknown
  ): Promise<{ notifications: unknown[]; unreadCount: number; meta: PaginationMeta }> {
    const { page, limit, skip } = parsePagination(pageInput, limitInput);
    const filter = { recipient: userId };

    const [notifications, total, unreadCount] = await Promise.all([
      Notification.find(filter)
        .populate('actor', 'fullName username avatar')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Notification.countDocuments(filter),
      Notification.countDocuments({ recipient: userId, isRead: false }),
    ]);

    return {
      notifications,
      unreadCount,
      meta: buildPaginationMeta(total, page, limit),
    };
  }

  async markAsRead(userId: string, notificationId: string): Promise<void> {
    const updated = await Notification.findOneAndUpdate(
      { _id: notificationId, recipient: userId },
      { isRead: true }
    );
    if (!updated) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Notification not found');
    }
  }

  async markAllAsRead(userId: string): Promise<void> {
    await Notification.updateMany({ recipient: userId, isRead: false }, { isRead: true });
  }

  async deleteNotification(userId: string, notificationId: string): Promise<void> {
    await Notification.findOneAndDelete({ _id: notificationId, recipient: userId });
  }

  async updatePreferences(userId: string, input: UpdateNotificationPrefsInput) {
    const setFields: Record<string, boolean> = {};
    for (const [key, val] of Object.entries(input)) {
      if (typeof val === 'boolean') {
        setFields[`notificationPreferences.${key}`] = val;
      }
    }

    const user = await User.findByIdAndUpdate(
      userId,
      { $set: setFields },
      { new: true }
    );

    if (!user) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, 'User not found');
    }

    return user;
  }
}

export const notificationService = new NotificationService();
