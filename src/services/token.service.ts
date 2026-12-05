import jwt, { type SignOptions } from 'jsonwebtoken';
import { env, redisClient } from '../config';
import { AUTH_CONSTANTS, HTTP_STATUS, MESSAGES, type UserRole } from '../constants';
import { Session, type UserDocument } from '../models';
import { ApiError, hashToken } from '../utils';

export interface AccessTokenPayload {
  userId: string;
  email: string;
  role: UserRole;
  sessionId: string;
}

export interface RefreshTokenPayload {
  userId: string;
  sessionId: string;
}

export interface SessionMeta {
  userAgent?: string;
  ipAddress?: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  sessionId: string;
}

const SESSION_CACHE_PREFIX = 'session:active:';

function parseDurationToMs(duration: string): number {
  const match = /^(\d+)([smhd])$/.exec(duration.trim());
  if (!match) return 7 * 24 * 60 * 60 * 1000;

  const value = Number(match[1]);
  const unit = match[2];
  const multipliers: Record<string, number> = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  };
  return value * multipliers[unit];
}

class TokenService {
  generateAccessToken(payload: AccessTokenPayload): string {
    return jwt.sign(payload, env.JWT_ACCESS_SECRET, {
      expiresIn: env.JWT_ACCESS_EXPIRES_IN as SignOptions['expiresIn'],
    });
  }

  generateRefreshToken(payload: RefreshTokenPayload): string {
    return jwt.sign(payload, env.JWT_REFRESH_SECRET, {
      expiresIn: env.JWT_REFRESH_EXPIRES_IN as SignOptions['expiresIn'],
    });
  }

  verifyAccessToken(token: string): AccessTokenPayload {
    try {
      return jwt.verify(token, env.JWT_ACCESS_SECRET) as AccessTokenPayload;
    } catch {
      throw new ApiError(HTTP_STATUS.UNAUTHORIZED, MESSAGES.AUTH.INVALID_TOKEN);
    }
  }

  verifyRefreshToken(token: string): RefreshTokenPayload {
    try {
      return jwt.verify(token, env.JWT_REFRESH_SECRET) as RefreshTokenPayload;
    } catch {
      throw new ApiError(HTTP_STATUS.UNAUTHORIZED, MESSAGES.AUTH.INVALID_TOKEN);
    }
  }

  async createSession(user: UserDocument, meta: SessionMeta): Promise<AuthTokens> {
    // Enforce max active sessions per user by revoking oldest if exceeded
    const activeSessions = await Session.find({
      userId: user._id,
      isRevoked: false,
      expiresAt: { $gt: new Date() },
    })
      .sort({ createdAt: 1 })
      .select('_id');

    if (activeSessions.length >= AUTH_CONSTANTS.MAX_ACTIVE_SESSIONS_PER_USER) {
      const oldest = activeSessions[0];
      await this.revokeSession(oldest._id.toString());
    }

    const expiresAt = new Date(Date.now() + parseDurationToMs(env.JWT_REFRESH_EXPIRES_IN));

    const session = new Session({
      userId: user._id,
      refreshTokenHash: 'pending',
      userAgent: meta.userAgent ?? 'unknown',
      ipAddress: meta.ipAddress ?? 'unknown',
      expiresAt,
    });

    const sessionId = session._id.toString();
    const userId = user._id.toString();

    const accessToken = this.generateAccessToken({
      userId,
      email: user.email,
      role: user.role,
      sessionId,
    });

    const refreshToken = this.generateRefreshToken({
      userId,
      sessionId,
    });

    session.refreshTokenHash = hashToken(refreshToken);
    await session.save();

    await this.cacheActiveSession(sessionId, expiresAt);

    return { accessToken, refreshToken, sessionId };
  }

  async rotateRefreshToken(
    refreshToken: string,
    user: UserDocument
  ): Promise<AuthTokens> {
    const decoded = this.verifyRefreshToken(refreshToken);
    const tokenHash = hashToken(refreshToken);

    const session = await Session.findOne({
      _id: decoded.sessionId,
      userId: user._id,
      isRevoked: false,
      expiresAt: { $gt: new Date() },
    });

    if (!session || session.refreshTokenHash !== tokenHash) {
      if (session) {
        await this.revokeSession(session._id.toString());
      }
      throw new ApiError(HTTP_STATUS.UNAUTHORIZED, MESSAGES.AUTH.SESSION_REVOKED);
    }

    const sessionId = session._id.toString();
    const userId = user._id.toString();

    const newAccessToken = this.generateAccessToken({
      userId,
      email: user.email,
      role: user.role,
      sessionId,
    });

    const newRefreshToken = this.generateRefreshToken({
      userId,
      sessionId,
    });

    session.refreshTokenHash = hashToken(newRefreshToken);
    session.expiresAt = new Date(Date.now() + parseDurationToMs(env.JWT_REFRESH_EXPIRES_IN));
    await session.save();

    await this.cacheActiveSession(sessionId, session.expiresAt);

    return {
      accessToken: newAccessToken,
      refreshToken: newRefreshToken,
      sessionId,
    };
  }

  async isSessionActive(sessionId: string): Promise<boolean> {
    const redis = redisClient.getClient();
    if (redis) {
      const cached = await redis.get(`${SESSION_CACHE_PREFIX}${sessionId}`);
      if (cached === '1') return true;
      if (cached === '0') return false;
    }

    const session = await Session.findOne({
      _id: sessionId,
      isRevoked: false,
      expiresAt: { $gt: new Date() },
    }).select('_id expiresAt');

    if (!session) {
      return false;
    }

    await this.cacheActiveSession(sessionId, session.expiresAt);
    return true;
  }

  async revokeSession(sessionId: string): Promise<void> {
    await Session.findByIdAndUpdate(sessionId, { isRevoked: true });
    const redis = redisClient.getClient();
    if (redis) {
      await redis.set(`${SESSION_CACHE_PREFIX}${sessionId}`, '0', 'EX', 3600);
    }
  }

  async revokeAllUserSessions(userId: string): Promise<void> {
    const sessions = await Session.find({ userId, isRevoked: false }).select('_id');
    await Session.updateMany({ userId, isRevoked: false }, { isRevoked: true });

    const redis = redisClient.getClient();
    if (redis && sessions.length > 0) {
      const pipeline = redis.pipeline();
      for (const s of sessions) {
        pipeline.set(`${SESSION_CACHE_PREFIX}${s._id.toString()}`, '0', 'EX', 3600);
      }
      await pipeline.exec();
    }
  }

  private async cacheActiveSession(sessionId: string, expiresAt: Date): Promise<void> {
    const redis = redisClient.getClient();
    if (!redis) return;

    const ttlSeconds = Math.max(1, Math.floor((expiresAt.getTime() - Date.now()) / 1000));
    await redis.set(`${SESSION_CACHE_PREFIX}${sessionId}`, '1', 'EX', ttlSeconds);
  }
}

export const tokenService = new TokenService();
