import { Router } from 'express';
import authRoutes from './auth.routes';
import bookmarkRoutes from './bookmark.routes';
import chatRoutes from './chat.routes';
import eventRoutes from './event.routes';
import intelligenceRoutes from './intelligence.routes';
import notificationRoutes from './notification.routes';
import postRoutes from './post.routes';
import safetyRoutes from './safety.routes';
import storyRoutes from './story.routes';
import userRoutes from './user.routes';

const router = Router();

router.get('/health', (_req, res) => {
  res.status(200).json({
    success: true,
    message: 'Social App API is healthy',
    timestamp: new Date().toISOString(),
  });
});

router.use('/auth', authRoutes);
router.use('/users', userRoutes);
router.use('/posts', postRoutes);
router.use('/chats', chatRoutes);
router.use('/notifications', notificationRoutes);
router.use('/safety', safetyRoutes);
router.use('/stories', storyRoutes);
router.use('/bookmarks', bookmarkRoutes);
router.use('/events', eventRoutes);
router.use('/intelligence', intelligenceRoutes);

export default router;
