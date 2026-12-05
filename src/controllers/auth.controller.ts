import type { CookieOptions, Request, Response } from 'express';
import { env } from '../config';
import { AUTH_CONSTANTS, HTTP_STATUS, MESSAGES } from '../constants';
import { Session } from '../models';
import { authService, oauthService, tokenService } from '../services';
import { ApiError, ApiResponse, asyncHandler } from '../utils';
import type {
  ChangePasswordInput,
  ForgotPasswordInput,
  GoogleAuthInput,
  LoginInput,
  RegisterInput,
  ResendOtpInput,
  ResetPasswordInput,
  VerifyEmailInput,
} from '../validators';

const refreshCookieOptions: CookieOptions = {
  httpOnly: true,
  secure: env.COOKIE_SECURE,
  sameSite: 'lax',
  maxAge: 7 * 24 * 60 * 60 * 1000,
  path: '/',
};

function getSessionMeta(req: Request) {
  return {
    userAgent: req.headers['user-agent'] ?? 'unknown',
    ipAddress: req.ip ?? 'unknown',
  };
}

export const register = asyncHandler(async (req: Request, res: Response) => {
  const input = req.body as RegisterInput;
  const { user } = await authService.register(input);

  return ApiResponse.created(res, MESSAGES.AUTH.REGISTERED, { user });
});

export const verifyEmail = asyncHandler(async (req: Request, res: Response) => {
  const input = req.body as VerifyEmailInput;
  await authService.verifyEmail(input);

  return ApiResponse.ok(res, MESSAGES.AUTH.EMAIL_VERIFIED);
});

export const resendOtp = asyncHandler(async (req: Request, res: Response) => {
  const input = req.body as ResendOtpInput;
  await authService.resendOtp(input);

  return ApiResponse.ok(res, MESSAGES.AUTH.OTP_SENT);
});

export const login = asyncHandler(async (req: Request, res: Response) => {
  const input = req.body as LoginInput;
  const { user, tokens } = await authService.login(input, getSessionMeta(req));

  res.cookie(AUTH_CONSTANTS.REFRESH_TOKEN_COOKIE_NAME, tokens.refreshToken, refreshCookieOptions);

  return ApiResponse.ok(res, MESSAGES.AUTH.LOGIN_SUCCESS, {
    user,
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
  });
});

export const googleLogin = asyncHandler(async (req: Request, res: Response) => {
  const { idToken } = req.body as GoogleAuthInput;
  const { user, tokens } = await authService.loginWithGoogleIdToken(idToken, getSessionMeta(req));

  res.cookie(AUTH_CONSTANTS.REFRESH_TOKEN_COOKIE_NAME, tokens.refreshToken, refreshCookieOptions);

  return ApiResponse.ok(res, MESSAGES.AUTH.GOOGLE_LOGIN_SUCCESS, {
    user,
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
  });
});

export const googleAuthRedirect = asyncHandler(async (_req: Request, res: Response) => {
  const url = oauthService.getGoogleAuthUrl();
  return res.redirect(url);
});

export const googleAuthCallback = asyncHandler(async (req: Request, res: Response) => {
  const code = req.query.code;
  if (typeof code !== 'string' || !code) {
    return res.redirect(`${env.CLIENT_URL}/login?error=google_auth_failed`);
  }

  try {
    const { tokens } = await authService.loginWithGoogleCode(code, getSessionMeta(req));
    res.cookie(AUTH_CONSTANTS.REFRESH_TOKEN_COOKIE_NAME, tokens.refreshToken, refreshCookieOptions);

    const redirectUrl = new URL(`${env.CLIENT_URL}/auth/callback`);
    redirectUrl.searchParams.set('accessToken', tokens.accessToken);
    redirectUrl.searchParams.set('refreshToken', tokens.refreshToken);

    return res.redirect(redirectUrl.toString());
  } catch {
    return res.redirect(`${env.CLIENT_URL}/login?error=google_auth_failed`);
  }
});

export const refreshToken = asyncHandler(async (req: Request, res: Response) => {
  const incomingToken =
    (req.cookies?.[AUTH_CONSTANTS.REFRESH_TOKEN_COOKIE_NAME] as string | undefined) ??
    (req.body?.refreshToken as string | undefined);

  if (!incomingToken) {
    throw new ApiError(HTTP_STATUS.UNAUTHORIZED, MESSAGES.AUTH.REFRESH_TOKEN_MISSING);
  }

  const tokens = await authService.refreshTokens(incomingToken);
  res.cookie(AUTH_CONSTANTS.REFRESH_TOKEN_COOKIE_NAME, tokens.refreshToken, refreshCookieOptions);

  return ApiResponse.ok(res, MESSAGES.AUTH.TOKEN_REFRESHED, {
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
  });
});

export const logout = asyncHandler(async (req: Request, res: Response) => {
  if (req.user?.sessionId) {
    await authService.logout(req.user.sessionId);
  }

  res.clearCookie(AUTH_CONSTANTS.REFRESH_TOKEN_COOKIE_NAME, { path: '/' });
  return ApiResponse.ok(res, MESSAGES.AUTH.LOGOUT_SUCCESS);
});

export const logoutAll = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) {
    throw new ApiError(HTTP_STATUS.UNAUTHORIZED, MESSAGES.AUTH.UNAUTHORIZED);
  }

  await authService.logoutAll(req.user.userId);
  res.clearCookie(AUTH_CONSTANTS.REFRESH_TOKEN_COOKIE_NAME, { path: '/' });
  return ApiResponse.ok(res, MESSAGES.AUTH.LOGOUT_ALL_SUCCESS);
});

export const forgotPassword = asyncHandler(async (req: Request, res: Response) => {
  const { email } = req.body as ForgotPasswordInput;
  await authService.forgotPassword(email);

  return ApiResponse.ok(res, MESSAGES.AUTH.PASSWORD_RESET_REQUESTED);
});

export const resetPassword = asyncHandler(async (req: Request, res: Response) => {
  const input = req.body as ResetPasswordInput;
  await authService.resetPassword(input);

  return ApiResponse.ok(res, MESSAGES.AUTH.PASSWORD_RESET_SUCCESS);
});

export const changePassword = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) {
    throw new ApiError(HTTP_STATUS.UNAUTHORIZED, MESSAGES.AUTH.UNAUTHORIZED);
  }

  const input = req.body as ChangePasswordInput;
  await authService.changePassword(req.user.userId, input);

  return ApiResponse.ok(res, MESSAGES.AUTH.PASSWORD_CHANGED);
});

export const getActiveSessions = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) {
    throw new ApiError(HTTP_STATUS.UNAUTHORIZED, MESSAGES.AUTH.UNAUTHORIZED);
  }

  const sessions = await Session.find({
    userId: req.user.userId,
    isRevoked: false,
    expiresAt: { $gt: new Date() },
  })
    .select('userAgent ipAddress createdAt updatedAt')
    .sort({ createdAt: -1 })
    .lean();

  const currentSessionId = req.user.sessionId;
  return ApiResponse.ok(res, 'Active sessions fetched', {
    sessions: sessions.map((s) => ({
      ...s,
      isCurrent: s._id.toString() === currentSessionId,
    })),
  });
});

export const revokeSpecificSession = asyncHandler(async (req: Request, res: Response) => {
  if (!req.user) {
    throw new ApiError(HTTP_STATUS.UNAUTHORIZED, MESSAGES.AUTH.UNAUTHORIZED);
  }
  const sessionId = Array.isArray(req.params.sessionId)
    ? req.params.sessionId[0]
    : req.params.sessionId;
  const session = await Session.findOne({ _id: sessionId, userId: req.user.userId });
  if (!session) {
    throw new ApiError(HTTP_STATUS.NOT_FOUND, 'Session not found');
  }
  await tokenService.revokeSession(sessionId);
  return ApiResponse.ok(res, 'Session revoked');
});
