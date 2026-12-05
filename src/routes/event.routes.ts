import { Router } from 'express';
import { eventController } from '../controllers';
import { authenticate, optionalAuth } from '../middleware';

const router = Router();

router.get('/', optionalAuth, eventController.listEvents);
router.post('/', authenticate, eventController.createEvent);
router.post('/:eventId/rsvp', authenticate, eventController.toggleRsvp);
router.delete('/:eventId', authenticate, eventController.deleteEvent);

export default router;
