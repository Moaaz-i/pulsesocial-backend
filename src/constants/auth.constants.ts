export enum AuthProvider {
  LOCAL = 'local',
  GOOGLE = 'google',
}

export enum OtpPurpose {
  EMAIL_VERIFICATION = 'email_verification',
  PASSWORD_RESET = 'password_reset',
}

export const AUTH_CONSTANTS = {
  OTP_LENGTH: 6,
  OTP_EXPIRES_IN_MINUTES: 15,
  RESET_TOKEN_EXPIRES_IN_MINUTES: 15,
  REFRESH_TOKEN_COOKIE_NAME: 'refreshToken',
  ACCESS_TOKEN_HEADER: 'authorization',
  MAX_ACTIVE_SESSIONS_PER_USER: 5,
} as const;
