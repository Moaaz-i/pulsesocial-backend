import { Router } from 'express';
import { notificationController } from '../controllers';
import { authenticate, validate } from '../middleware';
import {
  notificationIdParamSchema,
  paginationQuerySchema,
  updateNotificationPrefsSchema,
} from '../validators';

const router = Router();

router.get('/', authenticate, validate(paginationQuerySchema), notificationController.getNotifications);
router.patch('/read-all', authenticate, notificationController.markAllAsRead);
router.patch(
  '/preferences',
  authenticate,
  validate(updateNotificationPrefsSchema),
  notificationController.updatePreferences
);
router.patch(
  '/:id/read',
  authenticate,
  validate(notificationIdParamSchema),
  notificationController.markAsRead
);
router.delete(
  '/:id',
  authenticate,
  validate(notificationIdParamSchema),
  notificationController.deleteNotification
);

export default router;
