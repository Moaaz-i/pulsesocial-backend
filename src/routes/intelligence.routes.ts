import { Router } from 'express';
import { intelligenceController } from '../controllers';
import { authenticate, optionalAuth } from '../middleware';

const router = Router();

router.get('/feed', optionalAuth, intelligenceController.getRankedFeed);
router.get('/discovery', optionalAuth, intelligenceController.globalDiscovery);
router.get('/creator/analytics', authenticate, intelligenceController.getCreatorAnalytics);

export default router;
