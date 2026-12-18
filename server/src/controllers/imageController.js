import { sendSuccess } from '../utils/errors.js';

export function buildImageController({ cloudinaryService, imageService }) {
  return {
    async createUploadSignature(req, res, next) {
      try {
        const data = cloudinaryService.createSignedUploadParams({
          userId: req.user.id,
          ...req.body,
        });
        return sendSuccess(res, { statusCode: 200, data });
      } catch (err) {
        return next(err);
      }
    },

    async registerImage(req, res, next) {
      try {
        const image = await imageService.registerVerifiedUpload({
          userId: req.user.id,
          cloudinaryPublicId: req.body.cloudinaryPublicId,
          originalFilename: req.body.originalFilename,
        });
        return sendSuccess(res, { statusCode: 201, data: { image } });
      } catch (err) {
        return next(err);
      }
    },

    async listImages(req, res, next) {
      try {
        const result = await imageService.listOwnedImages(req.user.id, req.query);
        return sendSuccess(res, {
          statusCode: 200,
          data: { images: result.images },
          meta: result.meta,
        });
      } catch (err) {
        return next(err);
      }
    },

    async getImageById(req, res, next) {
      try {
        const image = await imageService.getOwnedImage(req.user.id, req.params.imageId);
        return sendSuccess(res, { statusCode: 200, data: { image } });
      } catch (err) {
        return next(err);
      }
    },

    async getDownloadInfo(req, res, next) {
      try {
        const data = await imageService.getDownloadInfo(req.user.id, req.params.imageId);
        return sendSuccess(res, { statusCode: 200, data });
      } catch (err) {
        return next(err);
      }
    },

    async deleteImage(req, res, next) {
      try {
        const data = await imageService.deleteOwnedImage(req.user.id, req.params.imageId);
        return sendSuccess(res, {
          statusCode: 200,
          message: 'Image deleted successfully',
          data,
        });
      } catch (err) {
        return next(err);
      }
    },
  };
}
