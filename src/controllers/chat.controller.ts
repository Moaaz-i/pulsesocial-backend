import type { Request, Response } from 'express';
import { HTTP_STATUS, MESSAGES } from '../constants';
import { persistValidatedImage } from '../middleware';
import { chatService } from '../services';
import { ApiError, ApiResponse, asyncHandler } from '../utils';
import type {
  AddGroupMemberInput,
  CreateGroupChatInput,
  LeaveGroupInput,
  SendMessageInput,
  StartDirectChatInput,
  TransferOwnershipInput,
  UpdateGroupSettingsInput,
} from '../validators';

function requireUserId(req: Request): string {
  if (!req.user) {
    throw new ApiError(HTTP_STATUS.UNAUTHORIZED, MESSAGES.AUTH.UNAUTHORIZED);
  }
  return req.user.userId;
}

function getParam(value: string | string[] | undefined): string {
  return Array.isArray(value) ? value[0] ?? '' : value ?? '';
}

export const getMyConversations = asyncHandler(async (req: Request, res: Response) => {
  const userId = requireUserId(req);
  const conversations = await chatService.getMyConversations(userId);
  return ApiResponse.ok(res, 'Conversations fetched', { conversations });
});

export const getPublicGroups = asyncHandler(async (req: Request, res: Response) => {
  const { groups, meta } = await chatService.getPublicGroups(
    req.user?.userId,
    req.query.page,
    req.query.limit
  );
  return ApiResponse.ok(res, 'Public groups fetched', { groups }, { pagination: meta });
});

export const startDirectChat = asyncHandler(async (req: Request, res: Response) => {
  const userId = requireUserId(req);
  const { targetUserId } = req.body as StartDirectChatInput;
  const conversation = await chatService.startOrGetDirectChat(userId, targetUserId);
  return ApiResponse.ok(res, 'Direct conversation ready', { conversation });
});

export const createGroupChat = asyncHandler(async (req: Request, res: Response) => {
  const userId = requireUserId(req);
  const input = req.body as CreateGroupChatInput;
  const conversation = await chatService.createGroupChat(userId, input);
  return ApiResponse.created(res, 'Group created successfully', { conversation });
});

export const updateGroupSettings = asyncHandler(async (req: Request, res: Response) => {
  const userId = requireUserId(req);
  const input = req.body as UpdateGroupSettingsInput;
  const conversation = await chatService.updateGroupSettings(
    getParam(req.params.conversationId),
    userId,
    input
  );
  return ApiResponse.ok(res, 'Group settings updated', { conversation });
});

export const toggleAdmin = asyncHandler(async (req: Request, res: Response) => {
  const userId = requireUserId(req);
  const conversation = await chatService.toggleAdmin(
    getParam(req.params.conversationId),
    userId,
    getParam(req.params.userId)
  );
  return ApiResponse.ok(res, 'Group admin updated', { conversation });
});

export const transferOwnership = asyncHandler(async (req: Request, res: Response) => {
  const userId = requireUserId(req);
  const { newOwnerId } = req.body as TransferOwnershipInput;
  const conversation = await chatService.transferOwnership(
    getParam(req.params.conversationId),
    userId,
    newOwnerId
  );
  return ApiResponse.ok(res, 'Group ownership transferred', { conversation });
});

export const deleteGroup = asyncHandler(async (req: Request, res: Response) => {
  const userId = requireUserId(req);
  await chatService.deleteGroup(getParam(req.params.conversationId), userId);
  return ApiResponse.ok(res, 'Group deleted permanently');
});

export const joinPublicGroup = asyncHandler(async (req: Request, res: Response) => {
  const userId = requireUserId(req);
  const conversation = await chatService.joinPublicGroup(
    getParam(req.params.conversationId),
    userId
  );
  return ApiResponse.ok(res, 'Joined group successfully', { conversation });
});

export const leaveGroup = asyncHandler(async (req: Request, res: Response) => {
  const userId = requireUserId(req);
  const { newOwnerId } = (req.body ?? {}) as LeaveGroupInput;
  const result = await chatService.leaveGroup(
    getParam(req.params.conversationId),
    userId,
    newOwnerId
  );
  return ApiResponse.ok(
    res,
    result.deleted ? 'Group deleted because no members remained' : 'Left group successfully',
    result
  );
});

export const addGroupMember = asyncHandler(async (req: Request, res: Response) => {
  const userId = requireUserId(req);
  const { userId: newMemberId } = req.body as AddGroupMemberInput;
  const conversation = await chatService.addGroupMember(
    getParam(req.params.conversationId),
    userId,
    newMemberId
  );
  return ApiResponse.ok(res, 'Member added to group', { conversation });
});

export const removeGroupMember = asyncHandler(async (req: Request, res: Response) => {
  const userId = requireUserId(req);
  const conversation = await chatService.removeGroupMember(
    getParam(req.params.conversationId),
    userId,
    getParam(req.params.userId)
  );
  return ApiResponse.ok(res, 'Member removed from group', { conversation });
});

export const getMessages = asyncHandler(async (req: Request, res: Response) => {
  const userId = requireUserId(req);
  const { messages, meta } = await chatService.getMessages(
    getParam(req.params.conversationId),
    userId,
    req.query.page,
    req.query.limit
  );
  return ApiResponse.ok(res, 'Messages fetched', { messages }, { pagination: meta });
});

export const sendMessage = asyncHandler(async (req: Request, res: Response) => {
  const userId = requireUserId(req);
  const { content, replyTo } = req.body as SendMessageInput;

  let imageUrl = '';
  if (req.file) {
    const relativePath = await persistValidatedImage(req.file, 'chats');
    imageUrl = `${req.protocol}://${req.get('host')}${relativePath}`;
  }

  const message = await chatService.sendMessage(
    getParam(req.params.conversationId),
    userId,
    content ?? '',
    imageUrl,
    replyTo
  );
  return ApiResponse.created(res, 'Message sent', { message });
});

export const deleteMessage = asyncHandler(async (req: Request, res: Response) => {
  const userId = requireUserId(req);
  await chatService.deleteMessage(
    getParam(req.params.conversationId),
    getParam(req.params.messageId),
    userId
  );
  return ApiResponse.ok(res, 'Message deleted');
});
