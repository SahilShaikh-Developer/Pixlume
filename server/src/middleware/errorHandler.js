import { AppError } from '../utils/errors.js';

export function notFoundHandler(req, _res, next) {
  return next(new AppError(404, 'ROUTE_NOT_FOUND', `Route ${req.method} ${req.originalUrl} not found.`));
}

export function createErrorHandler(env) {
  return function errorHandler(err, _req, res, _next) {
    if (err instanceof AppError) {
      return res.status(err.statusCode).json({
        success: false,
        error: {
          code: err.code,
          message: err.message,
          ...(err.details ? { details: err.details } : {}),
        },
      });
    }

    if (err instanceof SyntaxError && err.status === 400 && err.type === 'entity.parse.failed') {
      return res.status(400).json({
        success: false,
        error: {
          code: 'MALFORMED_JSON',
          message: 'Request body contains malformed JSON.',
        },
      });
    }

    if (err?.name === 'ValidationError') {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Database validation failed.',
        },
      });
    }

    if (err?.name === 'CastError') {
      return res.status(400).json({
        success: false,
        error: {
          code: 'INVALID_ID',
          message: 'Malformed resource identifier.',
        },
      });
    }

    if (err?.code === 11000) {
      return res.status(409).json({
        success: false,
        error: {
          code: 'DUPLICATE_RESOURCE',
          message: 'Resource conflict: duplicate key.',
        },
      });
    }

    if (!env?.isProduction) {
      // Never log secrets; only sanitized non-prod message
      console.error('[server error]', err?.message || err);
    }

    return res.status(500).json({
      success: false,
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'An unexpected server error occurred.',
      },
    });
  };
}
