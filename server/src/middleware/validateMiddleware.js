import { AppError } from '../utils/errors.js';

export function validateRequest({ body, query, params }) {
  return (req, _res, next) => {
    try {
      if (params) req.params = params.parse(req.params);
      if (query) req.query = query.parse(req.query);
      if (body) req.body = body.parse(req.body);
      return next();
    } catch (err) {
      const details = err?.issues?.map((i) => ({
        path: i.path.join('.'),
        message: i.message,
      }));
      return next(new AppError(400, 'VALIDATION_ERROR', details?.[0]?.message || 'Invalid request input.', details));
    }
  };
}
