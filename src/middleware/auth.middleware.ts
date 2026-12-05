import type { NextFunction, Request, Response } from 'express';
import { HTTP_STATUS, MESSAGES } from '../constants';
import { tokenService } from '../services';
import { ApiError } from '../utils';

function extractBearerToken(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  return authHeader.slice(7).trim() || null;
}

export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      throw new ApiError(HTTP_STATUS.UNAUTHORIZED, MESSAGES.AUTH.UNAUTHORIZED);
    }

    const payload = tokenService.verifyAccessToken(token);
    const isActive = await tokenService.isSessionActive(payload.sessionId);

    if (!isActive) {
      throw new ApiError(HTTP_STATUS.UNAUTHORIZED, MESSAGES.AUTH.SESSION_REVOKED);
    }

    req.user = {
      userId: payload.userId,
      email: payload.email,
      role: payload.role,
      sessionId: payload.sessionId,
    };

    next();
  } catch (error) {
    next(error);
  }
}

export async function optionalAuth(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      return next();
    }

    const payload = tokenService.verifyAccessToken(token);
    const isActive = await tokenService.isSessionActive(payload.sessionId);

    if (isActive) {
      req.user = {
        userId: payload.userId,
        email: payload.email,
        role: payload.role,
        sessionId: payload.sessionId,
      };
    }

    next();
  } catch {
    next();
  }
}
