import { z } from 'zod';
import { objectIdSchema } from './common.js';

export const resizeBodySchema = z
  .object({
    imageId: objectIdSchema,
    action: z.enum(['preview', 'save']),
    preset: z.enum([
      'instagram_square',
      'instagram_portrait',
      'instagram_story',
      'youtube_thumbnail',
      'hd',
      'custom',
    ]),
    width: z.number().int().min(16).max(8000),
    height: z.number().int().min(16).max(8000),
    maintainAspectRatio: z.boolean().default(true),
    cropMode: z.enum(['fit', 'fill', 'scale', 'pad']),
  })
  .strict()
  .refine(
    (d) => d.width * d.height <= 25_000_000,
    'Target dimensions width * height must not exceed 25,000,000 pixels.'
  )
  .refine(
    (d) => !(d.cropMode === 'scale' && d.maintainAspectRatio),
    'Scale crop mode requires maintainAspectRatio to be false.'
  );

export const compressBodySchema = z
  .object({
    imageId: objectIdSchema,
    action: z.enum(['preview', 'save']),
    preset: z.enum(['high_quality', 'balanced', 'max_compression', 'custom']),
    quality: z.number().int().min(1).max(100),
  })
  .strict();

export const filtersBodySchema = z
  .object({
    imageId: objectIdSchema,
    action: z.enum(['preview', 'save']),
    filters: z
      .object({
        grayscale: z.boolean().default(false),
        sepia: z.number().min(0).max(100).default(0),
        brightness: z.number().min(-99).max(100).default(0),
        contrast: z.number().min(-100).max(100).default(0),
        saturation: z.number().min(-100).max(100).default(0),
        blur: z.number().min(0).max(2000).default(0),
        sharpen: z.number().min(0).max(2000).default(0),
        vignette: z.number().min(0).max(100).default(0),
      })
      .strict(),
  })
  .strict();

export const convertBodySchema = z
  .object({
    imageId: objectIdSchema,
    action: z.enum(['preview', 'save']),
    targetFormat: z.enum(['jpg', 'jpeg', 'png', 'webp']),
    backgroundColor: z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/, 'backgroundColor must be a #RRGGBB hex color')
      .optional(),
  })
  .strict();
