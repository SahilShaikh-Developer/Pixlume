import { z } from 'zod';

export const googleAuthBodySchema = z
  .object({
    code: z.string().trim().min(1, 'Google authorization code is required').max(2048),
    redirectUri: z.string().trim().min(1).max(512).optional(),
  })
  .strict();

export const logoutBodySchema = z
  .object({
    allDevices: z.boolean().optional().default(false),
  })
  .strict();

export const updateProfileBodySchema = z
  .object({
    displayName: z.string().trim().min(1, 'Display name cannot be empty').max(80).optional(),
    preferences: z
      .object({
        theme: z.literal('dark').optional(),
        editorBackdrop: z.enum(['checkerboard', 'light', 'dark']).optional(),
      })
      .strict()
      .optional(),
  })
  .strict()
  .refine(
    (data) => data.displayName !== undefined || data.preferences !== undefined,
    'Provide displayName or preferences to update.'
  );
