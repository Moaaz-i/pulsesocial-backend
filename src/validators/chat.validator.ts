import { z } from 'zod';

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

export const startDirectChatSchema = z.object({
  body: z.object({
    targetUserId: z.string().regex(objectIdRegex, 'Invalid target user ID'),
  }),
});

export const createGroupChatSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2, 'Group name must be at least 2 characters').max(80),
    description: z.string().trim().max(300).optional().default(''),
    isPublicGroup: z.boolean().default(true),
    memberIds: z.array(z.string().regex(objectIdRegex)).optional().default([]),
  }),
});

export const updateGroupSettingsSchema = z.object({
  params: z.object({
    conversationId: z.string().regex(objectIdRegex, 'Invalid conversation ID'),
  }),
  body: z.object({
    name: z.string().trim().min(2).max(80).optional(),
    description: z.string().trim().max(300).optional(),
    isPublicGroup: z.boolean().optional(),
    onlyAdminsCanMessage: z.boolean().optional(),
    onlyAdminsCanInvite: z.boolean().optional(),
  }),
});

export const transferOwnershipSchema = z.object({
  params: z.object({
    conversationId: z.string().regex(objectIdRegex, 'Invalid conversation ID'),
  }),
  body: z.object({
    newOwnerId: z.string().regex(objectIdRegex, 'Invalid new owner user ID'),
  }),
});

export const leaveGroupSchema = z.object({
  params: z.object({
    conversationId: z.string().regex(objectIdRegex, 'Invalid conversation ID'),
  }),
  body: z
    .object({
      newOwnerId: z.string().regex(objectIdRegex, 'Invalid new owner user ID').optional(),
    })
    .optional()
    .default({}),
});

export const addGroupMemberSchema = z.object({
  params: z.object({
    conversationId: z.string().regex(objectIdRegex, 'Invalid conversation ID'),
  }),
  body: z.object({
    userId: z.string().regex(objectIdRegex, 'Invalid user ID'),
  }),
});

export const sendMessageSchema = z.object({
  params: z.object({
    conversationId: z.string().regex(objectIdRegex, 'Invalid conversation ID'),
  }),
  body: z.object({
    content: z.string().trim().max(3000).optional().default(''),
    replyTo: z.string().regex(objectIdRegex, 'Invalid reply message ID').optional(),
  }),
});

export const conversationIdParamSchema = z.object({
  params: z.object({
    conversationId: z.string().regex(objectIdRegex, 'Invalid conversation ID'),
  }),
});

export const messageIdParamSchema = z.object({
  params: z.object({
    conversationId: z.string().regex(objectIdRegex, 'Invalid conversation ID'),
    messageId: z.string().regex(objectIdRegex, 'Invalid message ID'),
  }),
});

export type StartDirectChatInput = z.infer<typeof startDirectChatSchema>['body'];
export type CreateGroupChatInput = z.infer<typeof createGroupChatSchema>['body'];
export type UpdateGroupSettingsInput = z.infer<typeof updateGroupSettingsSchema>['body'];
export type TransferOwnershipInput = z.infer<typeof transferOwnershipSchema>['body'];
export type LeaveGroupInput = z.infer<typeof leaveGroupSchema>['body'];
export type AddGroupMemberInput = z.infer<typeof addGroupMemberSchema>['body'];
export type SendMessageInput = z.infer<typeof sendMessageSchema>['body'];
