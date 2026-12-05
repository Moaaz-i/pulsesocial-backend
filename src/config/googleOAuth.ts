import { OAuth2Client } from 'google-auth-library';
import { env } from './env';

export const googleOAuthClient = new OAuth2Client(
  env.GOOGLE_CLIENT_ID || undefined,
  env.GOOGLE_CLIENT_SECRET || undefined,
  env.GOOGLE_CALLBACK_URL
);
