import { Router } from 'express';
import { validateRequest } from '../middleware/validateMiddleware.js';
import { removeBackgroundBodySchema } from '../validators/imageValidators.js';
import {
  compressBodySchema,
  convertBodySchema,
  filtersBodySchema,
  resizeBodySchema,
} from '../validators/transformValidators.js';

export function createTransformAndAiRouter({
  transformController,
  authMiddleware,
  transformLimiter,
  aiLimiter,
}) {
  const router = Router();

  router.post(
    '/transforms/resize',
    authMiddleware,
    transformLimiter,
    validateRequest({ body: resizeBodySchema }),
    transformController.resize
  );
  router.post(
    '/transforms/compress',
    authMiddleware,
    transformLimiter,
    validateRequest({ body: compressBodySchema }),
    transformController.compress
  );
  router.post(
    '/transforms/filters',
    authMiddleware,
    transformLimiter,
    validateRequest({ body: filtersBodySchema }),
    transformController.filters
  );
  router.post(
    '/transforms/convert',
    authMiddleware,
    transformLimiter,
    validateRequest({ body: convertBodySchema }),
    transformController.convert
  );
  router.post(
    '/ai/remove-background',
    authMiddleware,
    aiLimiter,
    validateRequest({ body: removeBackgroundBodySchema }),
    transformController.removeBackground
  );

  return router;
}
