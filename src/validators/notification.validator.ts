import { z } from 'zod';

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

export const notificationIdParamSchema = z.object({
  params: z.object({
    id: z.string().regex(objectIdRegex, 'Invalid notification ID'),
  }),
});

export const updateNotificationPrefsSchema = z.object({
  body: z.object({
    pushEnabled: z.boolean().optional(),
    soundEnabled: z.boolean().optional(),
    follow: z.boolean().optional(),
    followRequest: z.boolean().optional(),
    reaction: z.boolean().optional(),
    comment: z.boolean().optional(),
    message: z.boolean().optional(),
    groupInvite: z.boolean().optional(),
  }),
});

export type UpdateNotificationPrefsInput = z.infer<
  typeof updateNotificationPrefsSchema
>['body'];
