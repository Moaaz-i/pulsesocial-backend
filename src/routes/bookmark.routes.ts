import { Router } from 'express';
import { bookmarkController } from '../controllers';
import { authenticate, validate } from '../middleware';
import { postIdParamSchema } from '../validators';

const router = Router();

router.get('/', authenticate, bookmarkController.getMyBookmarks);
router.post('/:postId', authenticate, validate(postIdParamSchema), bookmarkController.toggleBookmark);

export default router;
