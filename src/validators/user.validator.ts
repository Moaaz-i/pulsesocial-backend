import { z } from 'zod';
import { ProfileVisibility, USER_CONSTANTS } from '../constants';

const objectIdRegex = /^[0-9a-fA-F]{24}$/;

export const updateProfileSchema = z.object({
  body: z
    .object({
      fullName: z.string().trim().min(2).max(80).optional(),
      username: z
        .string()
        .trim()
        .toLowerCase()
        .min(USER_CONSTANTS.USERNAME_MIN_LENGTH)
        .max(USER_CONSTANTS.USERNAME_MAX_LENGTH)
        .regex(/^[a-z0-9_]+$/, 'Username can only contain letters, numbers, and underscores')
        .optional(),
      bio: z.string().trim().max(USER_CONSTANTS.BIO_MAX_LENGTH).optional(),
      website: z.string().url('Website must be a valid URL').or(z.literal('')).optional(),
      location: z.string().trim().max(100).optional(),
      pronouns: z.string().trim().max(40).optional(),
      interests: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
      language: z.enum(['en', 'ar']).optional(),
      timezone: z.string().trim().max(60).optional(),
      accountType: z.enum(['personal', 'creator', 'business']).optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: 'At least one field must be provided for update',
    }),
});

export const updateSettingsSchema = z.object({
  body: z.object({
    visibility: z.nativeEnum(ProfileVisibility),
  }),
});

export const searchUsersSchema = z.object({
  query: z.object({
    q: z.string().trim().min(1, 'Search query is required').max(60),
    page: z.coerce.number().int().positive().optional(),
    limit: z.coerce.number().int().positive().max(USER_CONSTANTS.MAX_LIMIT).optional(),
  }),
});

export const paginationQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().int().positive().optional(),
    limit: z.coerce.number().int().positive().max(USER_CONSTANTS.MAX_LIMIT).optional(),
  }),
});

export const userIdParamSchema = z.object({
  params: z.object({
    userId: z.string().regex(objectIdRegex, 'Invalid user ID'),
  }),
});

export const usernameParamSchema = z.object({
  params: z.object({
    username: z.string().trim().min(USER_CONSTANTS.USERNAME_MIN_LENGTH),
  }),
});

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>['body'];
export type UpdateSettingsInput = z.infer<typeof updateSettingsSchema>['body'];
export type SearchUsersQuery = z.infer<typeof searchUsersSchema>['query'];
