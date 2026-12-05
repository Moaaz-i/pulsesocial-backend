import { env, googleOAuthClient } from '../config';
import { HTTP_STATUS, MESSAGES } from '../constants';
import { ApiError } from '../utils';

export interface GoogleProfile {
  googleId: string;
  email: string;
  fullName: string;
  avatar?: string;
  emailVerified: boolean;
}

class OAuthService {
  getGoogleAuthUrl(): string {
    if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) {
      throw new ApiError(
        HTTP_STATUS.INTERNAL_SERVER_ERROR,
        'Google OAuth is not configured on the server'
      );
    }

    return googleOAuthClient.generateAuthUrl({
      access_type: 'offline',
      scope: ['profile', 'email'],
      prompt: 'consent',
    });
  }

  async verifyGoogleIdToken(idToken: string): Promise<GoogleProfile> {
    if (!env.GOOGLE_CLIENT_ID) {
      throw new ApiError(
        HTTP_STATUS.INTERNAL_SERVER_ERROR,
        'Google OAuth is not configured on the server'
      );
    }

    try {
      const ticket = await googleOAuthClient.verifyIdToken({
        idToken,
        audience: env.GOOGLE_CLIENT_ID,
      });

      const payload = ticket.getPayload();
      if (!payload || !payload.email || !payload.sub) {
        throw new ApiError(HTTP_STATUS.UNAUTHORIZED, MESSAGES.AUTH.GOOGLE_AUTH_FAILED);
      }

      return {
        googleId: payload.sub,
        email: payload.email.toLowerCase(),
        fullName: payload.name ?? payload.email.split('@')[0],
        avatar: payload.picture,
        emailVerified: Boolean(payload.email_verified),
      };
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(HTTP_STATUS.UNAUTHORIZED, MESSAGES.AUTH.GOOGLE_AUTH_FAILED);
    }
  }

  async exchangeGoogleCode(code: string): Promise<GoogleProfile> {
    try {
      const { tokens } = await googleOAuthClient.getToken(code);
      if (!tokens.id_token) {
        throw new ApiError(HTTP_STATUS.UNAUTHORIZED, MESSAGES.AUTH.GOOGLE_AUTH_FAILED);
      }
      return this.verifyGoogleIdToken(tokens.id_token);
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(HTTP_STATUS.UNAUTHORIZED, MESSAGES.AUTH.GOOGLE_AUTH_FAILED);
    }
  }
}

export const oauthService = new OAuthService();
