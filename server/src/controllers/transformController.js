import { sendSuccess } from '../utils/errors.js';

export function buildTransformAndAiController({ transformService, aiService }) {
  return {
    async resize(req, res, next) {
      try {
        const data = await transformService.resize(req.user.id, req.body);
        return sendSuccess(res, {
          statusCode: req.body.action === 'save' ? 201 : 200,
          data,
        });
      } catch (err) {
        return next(err);
      }
    },

    async compress(req, res, next) {
      try {
        const data = await transformService.compress(req.user.id, req.body);
        return sendSuccess(res, {
          statusCode: req.body.action === 'save' ? 201 : 200,
          data,
        });
      } catch (err) {
        return next(err);
      }
    },

    async filters(req, res, next) {
      try {
        const data = await transformService.filters(req.user.id, req.body);
        return sendSuccess(res, {
          statusCode: req.body.action === 'save' ? 201 : 200,
          data,
        });
      } catch (err) {
        return next(err);
      }
    },

    async convert(req, res, next) {
      try {
        const data = await transformService.convert(req.user.id, req.body);
        return sendSuccess(res, {
          statusCode: req.body.action === 'save' ? 201 : 200,
          data,
        });
      } catch (err) {
        return next(err);
      }
    },

    async removeBackground(req, res, next) {
      try {
        const { statusCode, payload } = await aiService.removeBackground({
          userId: req.user.id,
          imageId: req.body.imageId,
          idempotencyKey: req.body.idempotencyKey,
        });
        return sendSuccess(res, {
          statusCode,
          message: statusCode === 202 ? 'Operation in progress' : 'Background removed successfully',
          data: payload,
        });
      } catch (err) {
        return next(err);
      }
    },
  };
}
