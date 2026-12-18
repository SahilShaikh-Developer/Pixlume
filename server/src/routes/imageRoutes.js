import { Router } from 'express';
import { validateRequest } from '../middleware/validateMiddleware.js';
import {
  imageIdParamsSchema,
  listImagesQuerySchema,
  registerImageBodySchema,
  uploadSignatureBodySchema,
} from '../validators/imageValidators.js';

export function createImageRouter({ imageController, authMiddleware, transformLimiter }) {
  const router = Router();
  router.use(authMiddleware);

  router.post(
    '/upload-signature',
    transformLimiter,
    validateRequest({ body: uploadSignatureBodySchema }),
    imageController.createUploadSignature
  );
  router.post(
    '/',
    transformLimiter,
    validateRequest({ body: registerImageBodySchema }),
    imageController.registerImage
  );
  router.get('/', validateRequest({ query: listImagesQuerySchema }), imageController.listImages);
  router.get(
    '/:imageId',
    validateRequest({ params: imageIdParamsSchema }),
    imageController.getImageById
  );
  router.get(
    '/:imageId/download',
    validateRequest({ params: imageIdParamsSchema }),
    imageController.getDownloadInfo
  );
  router.delete(
    '/:imageId',
    validateRequest({ params: imageIdParamsSchema }),
    imageController.deleteImage
  );

  return router;
}
