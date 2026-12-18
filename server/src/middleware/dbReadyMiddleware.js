import { isDatabaseConnected } from '../config/db.js';
import { AppError } from '../utils/errors.js';

/**
 * Rejects DB-backed requests fast with 503 whenever MongoDB is disconnected
 * rather than letting Mongoose queue operations indefinitely.
 * Note: /api/v1/health is mounted BEFORE this middleware and runs independently.
 */
export function dbReadyMiddleware(req, _res, next) {
  if (!isDatabaseConnected()) {
    return next(
      new AppError(503, 'DB_UNAVAILABLE', 'Database connection is currently unavailable.')
    );
  }
  return next();
}
