import type { Types } from 'mongoose';
import { redisClient } from '../config';
import { AUTH_CONSTANTS, HTTP_STATUS, MESSAGES, type OtpPurpose } from '../constants';
import { Otp } from '../models';
import { ApiError, generateNumericOtp, hashToken } from '../utils';

const OTP_CACHE_PREFIX = 'otp:';
const MAX_OTP_ATTEMPTS = 5;

class OtpService {
  private getRedisKey(email: string, purpose: OtpPurpose): string {
    return `${OTP_CACHE_PREFIX}${purpose}:${email.toLowerCase()}`;
  }

  async createOtp(
    userId: Types.ObjectId,
    email: string,
    purpose: OtpPurpose
  ): Promise<string> {
    const normalizedEmail = email.toLowerCase();
    const rawOtp = generateNumericOtp(AUTH_CONSTANTS.OTP_LENGTH);
    const codeHash = hashToken(rawOtp);
    const expiresAt = new Date(
      Date.now() + AUTH_CONSTANTS.OTP_EXPIRES_IN_MINUTES * 60 * 1000
    );

    await Otp.deleteMany({ email: normalizedEmail, purpose });

    await Otp.create({
      userId,
      email: normalizedEmail,
      codeHash,
      purpose,
      expiresAt,
    });

    const redis = redisClient.getClient();
    if (redis) {
      await redis.set(
        this.getRedisKey(normalizedEmail, purpose),
        codeHash,
        'EX',
        AUTH_CONSTANTS.OTP_EXPIRES_IN_MINUTES * 60
      );
    }

    return rawOtp;
  }

  async verifyOtp(email: string, rawOtp: string, purpose: OtpPurpose): Promise<void> {
    const normalizedEmail = email.toLowerCase();
    const incomingHash = hashToken(rawOtp);

    const otpDoc = await Otp.findOne({
      email: normalizedEmail,
      purpose,
      expiresAt: { $gt: new Date() },
    });

    if (!otpDoc) {
      throw new ApiError(HTTP_STATUS.BAD_REQUEST, MESSAGES.AUTH.INVALID_OR_EXPIRED_OTP);
    }

    if (otpDoc.attempts >= MAX_OTP_ATTEMPTS) {
      await otpDoc.deleteOne();
      throw new ApiError(HTTP_STATUS.TOO_MANY_REQUESTS, MESSAGES.AUTH.INVALID_OR_EXPIRED_OTP);
    }

    if (otpDoc.codeHash !== incomingHash) {
      otpDoc.attempts += 1;
      await otpDoc.save();
      throw new ApiError(HTTP_STATUS.BAD_REQUEST, MESSAGES.AUTH.INVALID_OR_EXPIRED_OTP);
    }

    await otpDoc.deleteOne();

    const redis = redisClient.getClient();
    if (redis) {
      await redis.del(this.getRedisKey(normalizedEmail, purpose));
    }
  }
}

export const otpService = new OtpService();
