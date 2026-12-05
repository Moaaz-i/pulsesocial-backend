import { Types } from 'mongoose';
import { HTTP_STATUS } from '../constants';
import { deleteLocalUploadIfExists } from '../middleware';
import { Conversation, Message, User } from '../models';
import { emitToConversation, emitToUser } from '../sockets';
import { ApiError, buildPaginationMeta, type PaginationMeta, parsePagination } from '../utils';
import type { CreateGroupChatInput, UpdateGroupSettingsInput } from '../validators';
import { notificationService } from './notification.service';

class ChatService {
  async getMyConversations(userId: string) {
    return Conversation.find({ participants: userId })
      .populate('participants', 'fullName username avatar visibility')
      .populate('createdBy', 'fullName username avatar')
      .populate({
        path: 'lastMessage',
        populate: { path: 'sender', select: 'fullName username avatar' },
      })
      .sort({ lastMessageAt: -1, updatedAt: -1 })
      .lean();
  }

  async getPublicGroups(
    userId?: string,
    pageInput?: unknown,
    limitInput?: unknown
  ): Promise<{ groups: unknown[]; meta: PaginationMeta }> {
    const { page, limit, skip } = parsePagination(pageInput, limitInput);
    const filter: Record<string, unknown> = { type: 'group', isPublicGroup: true };

    const [groups, total] = await Promise.all([
      Conversation.find(filter)
        .populate('participants', 'fullName username avatar')
        .populate('createdBy', 'fullName username avatar')
        .sort({ lastMessageAt: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Conversation.countDocuments(filter),
    ]);

    const enriched = groups.map((g) => ({
      ...g,
      isMember: userId
        ? g.participants.some((p: { _id: Types.ObjectId }) => p._id.toString() === userId)
        : false,
    }));

    return { groups: enriched, meta: buildPaginationMeta(total, page, limit) };
  }

  async startOrGetDirectChat(userId: string, targetUserId: string) {
    if (userId === targetUserId) {
      throw new ApiError(HTTP_STATUS.BAD_REQUEST, 'Cannot start a direct chat with yourself');
    }

    const targetExists = await User.exists({ _id: targetUserId, isActive: true });
    if (!targetExists) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, 'User not found');
    }

    let conversation = await Conversation.findOne({
      type: 'direct',
      participants: { $all: [userId, targetUserId], $size: 2 },
    })
      .populate('participants', 'fullName username avatar visibility')
      .populate({
        path: 'lastMessage',
        populate: { path: 'sender', select: 'fullName username avatar' },
      });

    if (!conversation) {
      const created = await Conversation.create({
        type: 'direct',
        isPublicGroup: false,
        participants: [userId, targetUserId],
        createdBy: userId,
      });

      conversation = await Conversation.findById(created._id)
        .populate('participants', 'fullName username avatar visibility')
        .populate({
          path: 'lastMessage',
          populate: { path: 'sender', select: 'fullName username avatar' },
        });
    }

    return conversation;
  }

  async createGroupChat(creatorId: string, input: CreateGroupChatInput) {
    const uniqueMembers = Array.from(new Set([creatorId, ...(input.memberIds ?? [])]));

    const created = await Conversation.create({
      type: 'group',
      name: input.name,
      description: input.description ?? '',
      isPublicGroup: input.isPublicGroup,
      participants: uniqueMembers,
      admins: [creatorId],
      createdBy: creatorId,
    });

    return Conversation.findById(created._id)
      .populate('participants', 'fullName username avatar visibility')
      .populate('createdBy', 'fullName username avatar')
      .lean();
  }

  async updateGroupSettings(
    conversationId: string,
    actorId: string,
    input: UpdateGroupSettingsInput
  ) {
    const group = await Conversation.findOne({ _id: conversationId, type: 'group' });
    if (!group) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Group not found');
    }

    const isOwnerOrAdmin =
      group.createdBy.toString() === actorId ||
      group.admins.some((id) => id.toString() === actorId);

    if (!isOwnerOrAdmin) {
      throw new ApiError(
        HTTP_STATUS.FORBIDDEN,
        'Only group owner or admins can update settings'
      );
    }

    if (input.name !== undefined) group.name = input.name;
    if (input.description !== undefined) group.description = input.description;
    if (input.isPublicGroup !== undefined) group.isPublicGroup = input.isPublicGroup;
    if (input.onlyAdminsCanMessage !== undefined) {
      group.settings.onlyAdminsCanMessage = input.onlyAdminsCanMessage;
    }
    if (input.onlyAdminsCanInvite !== undefined) {
      group.settings.onlyAdminsCanInvite = input.onlyAdminsCanInvite;
    }

    await group.save();

    return Conversation.findById(group._id)
      .populate('participants', 'fullName username avatar visibility')
      .populate('createdBy', 'fullName username avatar')
      .lean();
  }

  async toggleAdmin(conversationId: string, ownerId: string, targetUserId: string) {
    const group = await Conversation.findOne({ _id: conversationId, type: 'group' });
    if (!group) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Group not found');
    }

    if (group.createdBy.toString() !== ownerId) {
      throw new ApiError(HTTP_STATUS.FORBIDDEN, 'Only the group owner can manage admins');
    }

    if (targetUserId === ownerId) {
      throw new ApiError(HTTP_STATUS.BAD_REQUEST, 'Owner is always an admin');
    }

    const isMember = group.participants.some((id) => id.toString() === targetUserId);
    if (!isMember) {
      throw new ApiError(HTTP_STATUS.BAD_REQUEST, 'User is not a member of this group');
    }

    const isAdmin = group.admins.some((id) => id.toString() === targetUserId);
    if (isAdmin) {
      group.admins = group.admins.filter((id) => id.toString() !== targetUserId);
    } else {
      group.admins.push(new Types.ObjectId(targetUserId));
    }

    await group.save();

    return Conversation.findById(group._id)
      .populate('participants', 'fullName username avatar visibility')
      .populate('createdBy', 'fullName username avatar')
      .lean();
  }

  async transferOwnership(conversationId: string, ownerId: string, newOwnerId: string) {
    const group = await Conversation.findOne({ _id: conversationId, type: 'group' });
    if (!group) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Group not found');
    }

    if (group.createdBy.toString() !== ownerId) {
      throw new ApiError(
        HTTP_STATUS.FORBIDDEN,
        'Only the current group owner can transfer ownership'
      );
    }

    if (newOwnerId === ownerId) {
      throw new ApiError(HTTP_STATUS.BAD_REQUEST, 'You are already the group owner');
    }

    const isMember = group.participants.some((id) => id.toString() === newOwnerId);
    if (!isMember) {
      throw new ApiError(
        HTTP_STATUS.BAD_REQUEST,
        'New owner must already be a member of the group'
      );
    }

    group.createdBy = new Types.ObjectId(newOwnerId);
    if (!group.admins.some((id) => id.toString() === newOwnerId)) {
      group.admins.push(new Types.ObjectId(newOwnerId));
    }

    await group.save();

    await notificationService.notify({
      recipientId: newOwnerId,
      actorId: ownerId,
      type: 'group_invite',
      title: 'Group ownership transferred',
      body: `You are now the owner of "${group.name}"`,
      link: `/chat?id=${conversationId}`,
    });

    return Conversation.findById(group._id)
      .populate('participants', 'fullName username avatar visibility')
      .populate('createdBy', 'fullName username avatar')
      .lean();
  }

  async deleteGroup(conversationId: string, ownerId: string): Promise<void> {
    const group = await Conversation.findOne({ _id: conversationId, type: 'group' });
    if (!group) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Group not found');
    }

    if (group.createdBy.toString() !== ownerId) {
      throw new ApiError(HTTP_STATUS.FORBIDDEN, 'Only the group owner can delete the group');
    }

    await this.destroyGroupAndMessages(conversationId);
  }

  async joinPublicGroup(conversationId: string, userId: string) {
    const group = await Conversation.findOne({
      _id: conversationId,
      type: 'group',
      isPublicGroup: true,
    });

    if (!group) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Public group not found');
    }

    const alreadyMember = group.participants.some((id) => id.toString() === userId);
    if (!alreadyMember) {
      group.participants.push(new Types.ObjectId(userId));
      await group.save();
    }

    return Conversation.findById(group._id)
      .populate('participants', 'fullName username avatar visibility')
      .populate('createdBy', 'fullName username avatar')
      .lean();
  }

  async leaveGroup(
    conversationId: string,
    userId: string,
    newOwnerId?: string
  ): Promise<{ deleted: boolean }> {
    const group = await Conversation.findOne({
      _id: conversationId,
      type: 'group',
    });

    if (!group) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Group not found');
    }

    const isOwner = group.createdBy.toString() === userId;

    if (isOwner) {
      const otherMembers = group.participants.filter((id) => id.toString() !== userId);

      // Last person in the group -> delete the group so no orphan group exists
      if (otherMembers.length === 0) {
        await this.destroyGroupAndMessages(conversationId);
        return { deleted: true };
      }

      if (!newOwnerId) {
        throw new ApiError(
          HTTP_STATUS.BAD_REQUEST,
          'You must transfer group ownership to another member before leaving.'
        );
      }

      const validNewOwner = otherMembers.some((id) => id.toString() === newOwnerId);
      if (!validNewOwner) {
        throw new ApiError(
          HTTP_STATUS.BAD_REQUEST,
          'Selected new owner must be a member of the group.'
        );
      }

      group.createdBy = new Types.ObjectId(newOwnerId);
      if (!group.admins.some((id) => id.toString() === newOwnerId)) {
        group.admins.push(new Types.ObjectId(newOwnerId));
      }
    }

    group.participants = group.participants.filter((id) => id.toString() !== userId);
    group.admins = group.admins.filter((id) => id.toString() !== userId);
    await group.save();

    return { deleted: false };
  }

  async addGroupMember(conversationId: string, actorId: string, newMemberId: string) {
    const group = await Conversation.findOne({
      _id: conversationId,
      type: 'group',
    });

    if (!group) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Group not found');
    }

    const isParticipant = group.participants.some((id) => id.toString() === actorId);
    const isOwnerOrAdmin =
      group.createdBy.toString() === actorId ||
      group.admins.some((id) => id.toString() === actorId);

    if (group.settings?.onlyAdminsCanInvite !== false) {
      if (!isOwnerOrAdmin) {
        throw new ApiError(
          HTTP_STATUS.FORBIDDEN,
          'Only the group owner or admins can invite people'
        );
      }
    } else if (!isParticipant) {
      throw new ApiError(HTTP_STATUS.FORBIDDEN, 'You must be a member to invite people');
    }

    const userExists = await User.exists({ _id: newMemberId, isActive: true });
    if (!userExists) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, 'User not found');
    }

    if (!group.participants.some((id) => id.toString() === newMemberId)) {
      group.participants.push(new Types.ObjectId(newMemberId));
      await group.save();

      emitToUser(newMemberId, 'notification:group_invite', {
        conversationId,
        groupName: group.name,
      });

      await notificationService.notify({
        recipientId: newMemberId,
        actorId,
        type: 'group_invite',
        title: 'Group invitation',
        body: `You were added to "${group.name}"`,
        link: `/chat?id=${conversationId}`,
      });
    }

    return Conversation.findById(group._id)
      .populate('participants', 'fullName username avatar visibility')
      .populate('createdBy', 'fullName username avatar')
      .lean();
  }

  async removeGroupMember(conversationId: string, actorId: string, targetUserId: string) {
    const group = await Conversation.findOne({
      _id: conversationId,
      type: 'group',
    });

    if (!group) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Group not found');
    }

    const isOwnerOrAdmin =
      group.createdBy.toString() === actorId ||
      group.admins.some((id) => id.toString() === actorId);

    if (!isOwnerOrAdmin) {
      throw new ApiError(
        HTTP_STATUS.FORBIDDEN,
        'Only the group owner or admins can remove members'
      );
    }

    if (group.createdBy.toString() === targetUserId) {
      throw new ApiError(HTTP_STATUS.BAD_REQUEST, 'Cannot remove the group owner');
    }

    group.participants = group.participants.filter((id) => id.toString() !== targetUserId);
    group.admins = group.admins.filter((id) => id.toString() !== targetUserId);
    await group.save();

    return Conversation.findById(group._id)
      .populate('participants', 'fullName username avatar visibility')
      .populate('createdBy', 'fullName username avatar')
      .lean();
  }

  async getMessages(
    conversationId: string,
    userId: string,
    pageInput?: unknown,
    limitInput?: unknown
  ): Promise<{ messages: unknown[]; meta: PaginationMeta }> {
    const conversation = await Conversation.findById(conversationId);
    if (!conversation) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Conversation not found');
    }

    const isParticipant = conversation.participants.some((id) => id.toString() === userId);
    if (!isParticipant && !conversation.isPublicGroup) {
      throw new ApiError(HTTP_STATUS.FORBIDDEN, 'You do not have access to this conversation');
    }

    const { page, limit, skip } = parsePagination(pageInput, limitInput);
    const filter = { conversation: conversationId };

    const [messages, total] = await Promise.all([
      Message.find(filter)
        .populate('sender', 'fullName username avatar')
        .populate({
          path: 'replyTo',
          select: 'content image sender',
          populate: { path: 'sender', select: 'fullName username' },
        })
        .sort({ createdAt: 1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Message.countDocuments(filter),
    ]);

    return { messages, meta: buildPaginationMeta(total, page, limit) };
  }

  async sendMessage(
    conversationId: string,
    senderId: string,
    content: string,
    image = '',
    replyTo?: string
  ) {
    if (!content.trim() && !image) {
      throw new ApiError(HTTP_STATUS.BAD_REQUEST, 'Message content or image is required');
    }

    const conversation = await Conversation.findById(conversationId);
    if (!conversation) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Conversation not found');
    }

    const isParticipant = conversation.participants.some((id) => id.toString() === senderId);
    if (!isParticipant) {
      throw new ApiError(HTTP_STATUS.FORBIDDEN, 'Join the conversation before sending messages');
    }

    if (conversation.type === 'group' && conversation.settings?.onlyAdminsCanMessage) {
      const isOwnerOrAdmin =
        conversation.createdBy.toString() === senderId ||
        conversation.admins.some((id) => id.toString() === senderId);
      if (!isOwnerOrAdmin) {
        throw new ApiError(
          HTTP_STATUS.FORBIDDEN,
          'Only group admins can send messages in this group'
        );
      }
    }

    const message = await Message.create({
      conversation: conversationId,
      sender: senderId,
      content: content.trim(),
      image,
      replyTo: replyTo ? new Types.ObjectId(replyTo) : undefined,
      readBy: [senderId],
    });

    conversation.lastMessage = message._id;
    conversation.lastMessageAt = new Date();
    await conversation.save();

    const populatedMessage = await Message.findById(message._id)
      .populate('sender', 'fullName username avatar')
      .populate({
        path: 'replyTo',
        select: 'content image sender',
        populate: { path: 'sender', select: 'fullName username' },
      })
      .lean();

    emitToConversation(conversationId, 'chat:message', {
      conversationId,
      message: populatedMessage,
    });

    const senderDoc = await User.findById(senderId).select('fullName');
    const preview = content.trim() ? content.trim().slice(0, 60) : 'Sent an image';

    for (const participantId of conversation.participants) {
      const pid = participantId.toString();
      if (pid !== senderId) {
        emitToUser(pid, 'chat:notification', {
          conversationId,
          message: populatedMessage,
        });

        await notificationService.notify({
          recipientId: pid,
          actorId: senderId,
          type: 'message',
          title:
            conversation.type === 'group'
              ? `${senderDoc?.fullName ?? 'Someone'} in ${conversation.name}`
              : senderDoc?.fullName ?? 'New message',
          body: preview,
          link: `/chat?id=${conversationId}`,
        });
      }
    }

    return populatedMessage;
  }

  async deleteMessage(conversationId: string, messageId: string, userId: string): Promise<void> {
    const [conversation, message] = await Promise.all([
      Conversation.findById(conversationId),
      Message.findOne({ _id: messageId, conversation: conversationId }),
    ]);

    if (!conversation || !message) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Message not found');
    }

    const isSender = message.sender.toString() === userId;
    const isGroupAdmin =
      conversation.type === 'group' &&
      (conversation.createdBy.toString() === userId ||
        conversation.admins.some((id) => id.toString() === userId));

    if (!isSender && !isGroupAdmin) {
      throw new ApiError(HTTP_STATUS.FORBIDDEN, 'You cannot delete this message');
    }

    if (message.image) {
      await deleteLocalUploadIfExists(message.image);
    }

    await message.deleteOne();
    emitToConversation(conversationId, 'chat:message_deleted', {
      conversationId,
      messageId,
    });
  }

  private async destroyGroupAndMessages(conversationId: string): Promise<void> {
    const mediaMessages = await Message.find({
      conversation: conversationId,
      image: { $ne: '' },
    }).select('image');

    for (const m of mediaMessages) {
      if (m.image) {
        await deleteLocalUploadIfExists(m.image);
      }
    }

    await Promise.all([
      Message.deleteMany({ conversation: conversationId }),
      Conversation.findByIdAndDelete(conversationId),
    ]);
  }
}

export const chatService = new ChatService();
