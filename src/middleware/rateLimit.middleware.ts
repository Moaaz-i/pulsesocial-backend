import rateLimit from 'express-rate-limit';
import { HTTP_STATUS, MESSAGES } from '../constants';

export const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5000,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: MESSAGES.COMMON.TOO_MANY_REQUESTS,
  },
  statusCode: HTTP_STATUS.TOO_MANY_REQUESTS,
});

export const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: MESSAGES.COMMON.TOO_MANY_REQUESTS,
  },
  statusCode: HTTP_STATUS.TOO_MANY_REQUESTS,
});
