import { Router } from 'express';
import { safetyController } from '../controllers';
import { authenticate, validate } from '../middleware';
import { userIdParamSchema } from '../validators';

const router = Router();

router.get('/blocked', authenticate, safetyController.getBlockedUsers);
router.post('/block/:userId', authenticate, validate(userIdParamSchema), safetyController.blockUser);
router.delete('/block/:userId', authenticate, validate(userIdParamSchema), safetyController.unblockUser);

router.get('/muted', authenticate, safetyController.getMutedUsers);
router.post('/mute/:userId', authenticate, validate(userIdParamSchema), safetyController.muteUser);
router.delete('/mute/:userId', authenticate, validate(userIdParamSchema), safetyController.unmuteUser);

router.post('/report', authenticate, safetyController.createReport);
router.get('/reports', authenticate, safetyController.getModerationQueue);
router.patch('/reports/:reportId', authenticate, safetyController.reviewReport);

export default router;
