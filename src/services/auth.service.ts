import { env } from '../config';
import { AuthProvider, HTTP_STATUS, MESSAGES, OtpPurpose } from '../constants';
import { User, type UserDocument } from '../models';
import { ApiError } from '../utils';
import type {
  ChangePasswordInput,
  LoginInput,
  RegisterInput,
  ResendOtpInput,
  ResetPasswordInput,
  VerifyEmailInput,
} from '../validators';
import { emailService } from './email.service';
import { type GoogleProfile, oauthService } from './oauth.service';
import { otpService } from './otp.service';
import { type AuthTokens, type SessionMeta, tokenService } from './token.service';

export interface AuthResult {
  user: UserDocument;
  tokens: AuthTokens;
}

class AuthService {
  async register(input: RegisterInput): Promise<{ user: UserDocument }> {
    const existingEmail = await User.findOne({ email: input.email });
    if (existingEmail) {
      throw new ApiError(HTTP_STATUS.CONFLICT, MESSAGES.AUTH.EMAIL_ALREADY_EXISTS);
    }

    const existingUsername = await User.findOne({ username: input.username });
    if (existingUsername) {
      throw new ApiError(HTTP_STATUS.CONFLICT, MESSAGES.AUTH.USERNAME_ALREADY_EXISTS);
    }

    const user = await User.create({
      fullName: input.fullName,
      username: input.username,
      email: input.email,
      password: input.password,
      provider: AuthProvider.LOCAL,
    });

    const otp = await otpService.createOtp(user._id, user.email, OtpPurpose.EMAIL_VERIFICATION);
    await emailService.sendVerificationOtp(user.email, user.fullName, otp);

    return { user };
  }

  async verifyEmail(input: VerifyEmailInput): Promise<void> {
    await otpService.verifyOtp(input.email, input.otp, OtpPurpose.EMAIL_VERIFICATION);

    const user = await User.findOneAndUpdate(
      { email: input.email },
      { isEmailVerified: true },
      { new: true }
    );

    if (!user) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, MESSAGES.USER.NOT_FOUND);
    }
  }

  async resendOtp(input: ResendOtpInput): Promise<void> {
    const user = await User.findOne({ email: input.email });
    if (!user) {
      // Avoid leaking whether email exists
      return;
    }

    const otp = await otpService.createOtp(user._id, user.email, input.purpose);

    if (input.purpose === OtpPurpose.EMAIL_VERIFICATION) {
      await emailService.sendVerificationOtp(user.email, user.fullName, otp);
    } else {
      const resetUrl = `${env.CLIENT_URL}/reset-password?email=${encodeURIComponent(user.email)}&otp=${otp}`;
      await emailService.sendPasswordResetOtp(user.email, user.fullName, otp, resetUrl);
    }
  }

  async login(input: LoginInput, meta: SessionMeta): Promise<AuthResult> {
    const user = await User.findOne({ email: input.email }).select('+password');
    if (!user || !user.password) {
      throw new ApiError(HTTP_STATUS.UNAUTHORIZED, MESSAGES.AUTH.INVALID_CREDENTIALS);
    }

    const isMatch = await user.comparePassword(input.password);
    if (!isMatch) {
      throw new ApiError(HTTP_STATUS.UNAUTHORIZED, MESSAGES.AUTH.INVALID_CREDENTIALS);
    }

    if (!user.isEmailVerified) {
      throw new ApiError(HTTP_STATUS.FORBIDDEN, MESSAGES.AUTH.EMAIL_NOT_VERIFIED);
    }

    user.lastLoginAt = new Date();
    await user.save();

    const tokens = await tokenService.createSession(user, meta);
    return { user, tokens };
  }

  async loginWithGoogleIdToken(idToken: string, meta: SessionMeta): Promise<AuthResult> {
    const profile = await oauthService.verifyGoogleIdToken(idToken);
    return this.handleGoogleProfile(profile, meta);
  }

  async loginWithGoogleCode(code: string, meta: SessionMeta): Promise<AuthResult> {
    const profile = await oauthService.exchangeGoogleCode(code);
    return this.handleGoogleProfile(profile, meta);
  }

  async refreshTokens(refreshToken: string): Promise<AuthTokens> {
    const decoded = tokenService.verifyRefreshToken(refreshToken);
    const user = await User.findById(decoded.userId);

    if (!user || !user.isActive) {
      throw new ApiError(HTTP_STATUS.UNAUTHORIZED, MESSAGES.AUTH.SESSION_REVOKED);
    }

    return tokenService.rotateRefreshToken(refreshToken, user);
  }

  async logout(sessionId: string): Promise<void> {
    await tokenService.revokeSession(sessionId);
  }

  async logoutAll(userId: string): Promise<void> {
    await tokenService.revokeAllUserSessions(userId);
  }

  async forgotPassword(email: string): Promise<void> {
    const user = await User.findOne({ email });
    if (!user) {
      return;
    }

    const otp = await otpService.createOtp(user._id, user.email, OtpPurpose.PASSWORD_RESET);
    const resetUrl = `${env.CLIENT_URL}/reset-password?email=${encodeURIComponent(user.email)}&otp=${otp}`;
    await emailService.sendPasswordResetOtp(user.email, user.fullName, otp, resetUrl);
  }

  async resetPassword(input: ResetPasswordInput): Promise<void> {
    await otpService.verifyOtp(input.email, input.otp, OtpPurpose.PASSWORD_RESET);

    const user = await User.findOne({ email: input.email }).select('+password');
    if (!user) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, MESSAGES.USER.NOT_FOUND);
    }

    user.password = input.newPassword;
    await user.save();

    await tokenService.revokeAllUserSessions(user._id.toString());
  }

  async changePassword(userId: string, input: ChangePasswordInput): Promise<void> {
    const user = await User.findById(userId).select('+password');
    if (!user || !user.password) {
      throw new ApiError(HTTP_STATUS.NOT_FOUND, MESSAGES.USER.NOT_FOUND);
    }

    const isMatch = await user.comparePassword(input.currentPassword);
    if (!isMatch) {
      throw new ApiError(HTTP_STATUS.BAD_REQUEST, MESSAGES.AUTH.INVALID_CREDENTIALS);
    }

    user.password = input.newPassword;
    await user.save();

    await tokenService.revokeAllUserSessions(userId);
  }

  private async handleGoogleProfile(
    profile: GoogleProfile,
    meta: SessionMeta
  ): Promise<AuthResult> {
    let user = await User.findOne({
      $or: [{ googleId: profile.googleId }, { email: profile.email }],
    });

    if (!user) {
      const username = await this.generateUniqueUsername(profile.email.split('@')[0]);
      user = await User.create({
        fullName: profile.fullName,
        username,
        email: profile.email,
        googleId: profile.googleId,
        provider: AuthProvider.GOOGLE,
        avatar: profile.avatar ?? '',
        isEmailVerified: profile.emailVerified,
      });
    } else {
      let modified = false;
      if (!user.googleId) {
        user.googleId = profile.googleId;
        modified = true;
      }
      if (!user.isEmailVerified && profile.emailVerified) {
        user.isEmailVerified = true;
        modified = true;
      }
      if (!user.avatar && profile.avatar) {
        user.avatar = profile.avatar;
        modified = true;
      }
      user.lastLoginAt = new Date();
      if (modified || user.isModified('lastLoginAt')) {
        await user.save();
      }
    }

    const tokens = await tokenService.createSession(user, meta);
    return { user, tokens };
  }

  private async generateUniqueUsername(base: string): Promise<string> {
    const sanitized = base.toLowerCase().replace(/[^a-z0-9_]/g, '').slice(0, 20) || 'user';
    let candidate = sanitized;
    let counter = 1;

    while (await User.exists({ username: candidate })) {
      candidate = `${sanitized}_${counter}`;
      counter += 1;
    }

    return candidate;
  }
}

export const authService = new AuthService();
