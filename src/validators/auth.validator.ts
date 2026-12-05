import { z } from 'zod';
import { OtpPurpose, USER_CONSTANTS } from '../constants';

const passwordRule = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password must be at most 72 characters')
  .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
  .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
  .regex(/[0-9]/, 'Password must contain at least one number');

const usernameRule = z
  .string()
  .trim()
  .toLowerCase()
  .min(USER_CONSTANTS.USERNAME_MIN_LENGTH)
  .max(USER_CONSTANTS.USERNAME_MAX_LENGTH)
  .regex(/^[a-z0-9_]+$/, 'Username can only contain letters, numbers, and underscores');

export const registerSchema = z.object({
  body: z.object({
    fullName: z.string().trim().min(2).max(80),
    username: usernameRule,
    email: z.string().trim().email().toLowerCase(),
    password: passwordRule,
  }),
});

export const verifyEmailSchema = z.object({
  body: z.object({
    email: z.string().trim().email().toLowerCase(),
    otp: z.string().trim().length(6, 'OTP must be 6 digits'),
  }),
});

export const resendOtpSchema = z.object({
  body: z.object({
    email: z.string().trim().email().toLowerCase(),
    purpose: z.nativeEnum(OtpPurpose).default(OtpPurpose.EMAIL_VERIFICATION),
  }),
});

export const loginSchema = z.object({
  body: z.object({
    email: z.string().trim().email().toLowerCase(),
    password: z.string().min(1, 'Password is required'),
  }),
});

export const refreshTokenSchema = z.object({
  body: z.object({
    refreshToken: z.string().min(1).optional(),
  }),
});

export const forgotPasswordSchema = z.object({
  body: z.object({
    email: z.string().trim().email().toLowerCase(),
  }),
});

export const resetPasswordSchema = z.object({
  body: z.object({
    email: z.string().trim().email().toLowerCase(),
    otp: z.string().trim().min(6, 'OTP or reset token is required'),
    newPassword: passwordRule,
  }),
});

export const changePasswordSchema = z.object({
  body: z.object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: passwordRule,
  }),
});

export const googleAuthSchema = z.object({
  body: z.object({
    idToken: z.string().min(1, 'Google ID token is required'),
  }),
});

export type RegisterInput = z.infer<typeof registerSchema>['body'];
export type VerifyEmailInput = z.infer<typeof verifyEmailSchema>['body'];
export type ResendOtpInput = z.infer<typeof resendOtpSchema>['body'];
export type LoginInput = z.infer<typeof loginSchema>['body'];
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>['body'];
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>['body'];
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>['body'];
export type GoogleAuthInput = z.infer<typeof googleAuthSchema>['body'];
