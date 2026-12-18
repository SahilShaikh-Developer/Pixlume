import { z } from 'zod';
import { objectIdSchema } from './common.js';

export const uploadSignatureBodySchema = z
  .object({
    filename: z.string().trim().min(1).max(255),
    mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
    bytes: z.number().int().positive(),
    width: z.number().int().positive().optional(),
    height: z.number().int().positive().optional(),
  })
  .strict();

export const registerImageBodySchema = z
  .object({
    cloudinaryPublicId: z.string().trim().min(1).max(512),
    originalFilename: z.string().trim().min(1).max(255),
  })
  .strict();

export const imageIdParamsSchema = z
  .object({
    imageId: objectIdSchema,
  })
  .strict();

export const listImagesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
  processingType: z
    .enum([
      'all',
      'upload',
      'background_removal',
      'resize',
      'compress',
      'filter',
      'format_convert',
    ])
    .default('all'),
  assetRole: z.enum(['all', 'original', 'processed']).default('all'),
  search: z.string().trim().max(100).optional().default(''),
  sort: z.enum(['newest', 'oldest', 'largest']).default('newest'),
});

export const removeBackgroundBodySchema = z
  .object({
    imageId: objectIdSchema,
    idempotencyKey: z.string().trim().min(1).max(128).optional(),
  })
  .strict();
