import { Router } from 'express';
import { chatController } from '../controllers';
import { authenticate, optionalAuth, uploadSingleImage, validate } from '../middleware';
import {
  addGroupMemberSchema,
  conversationIdParamSchema,
  createGroupChatSchema,
  leaveGroupSchema,
  messageIdParamSchema,
  paginationQuerySchema,
  sendMessageSchema,
  startDirectChatSchema,
  transferOwnershipSchema,
  updateGroupSettingsSchema,
} from '../validators';

const router = Router();

router.get('/', authenticate, chatController.getMyConversations);
router.get(
  '/groups/public',
  optionalAuth,
  validate(paginationQuerySchema),
  chatController.getPublicGroups
);

router.post('/direct', authenticate, validate(startDirectChatSchema), chatController.startDirectChat);
router.post('/group', authenticate, validate(createGroupChatSchema), chatController.createGroupChat);

router.patch(
  '/:conversationId/settings',
  authenticate,
  validate(updateGroupSettingsSchema),
  chatController.updateGroupSettings
);
router.patch(
  '/:conversationId/admins/:userId',
  authenticate,
  chatController.toggleAdmin
);
router.post(
  '/:conversationId/transfer-ownership',
  authenticate,
  validate(transferOwnershipSchema),
  chatController.transferOwnership
);
router.delete(
  '/:conversationId',
  authenticate,
  validate(conversationIdParamSchema),
  chatController.deleteGroup
);

router.post(
  '/:conversationId/join',
  authenticate,
  validate(conversationIdParamSchema),
  chatController.joinPublicGroup
);
router.post(
  '/:conversationId/leave',
  authenticate,
  validate(leaveGroupSchema),
  chatController.leaveGroup
);
router.post(
  '/:conversationId/members',
  authenticate,
  validate(addGroupMemberSchema),
  chatController.addGroupMember
);
router.delete(
  '/:conversationId/members/:userId',
  authenticate,
  chatController.removeGroupMember
);

router.get(
  '/:conversationId/messages',
  authenticate,
  validate(conversationIdParamSchema),
  validate(paginationQuerySchema),
  chatController.getMessages
);
router.post(
  '/:conversationId/messages',
  authenticate,
  uploadSingleImage('image', false),
  validate(sendMessageSchema),
  chatController.sendMessage
);
router.delete(
  '/:conversationId/messages/:messageId',
  authenticate,
  validate(messageIdParamSchema),
  chatController.deleteMessage
);

export default router;
