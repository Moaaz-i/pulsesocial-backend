import { Router } from 'express';
import { storyController } from '../controllers';
import { authenticate, optionalAuth, uploadSingleMedia } from '../middleware';

const router = Router();

router.get('/', optionalAuth, storyController.getStoriesFeed);
router.post('/', authenticate, uploadSingleMedia('media', false), storyController.createStory);
router.post('/:storyId/view', authenticate, storyController.markViewed);
router.post('/:storyId/react', authenticate, storyController.reactToStory);
router.delete('/:storyId', authenticate, storyController.deleteStory);

export default router;
