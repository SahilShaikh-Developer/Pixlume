import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';
import { AppError } from '../utils/errors.js';

export function buildAuthMiddleware(env) {
  return async function authMiddleware(req, _res, next) {
    try {
      const authHeader = req.get('authorization') || '';
      const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
      if (!token) {
        return next(new AppError(401, 'UNAUTHORIZED', 'Authentication token is required.'));
      }

      let decoded;
      try {
        decoded = jwt.verify(token, env.JWT_ACCESS_SECRET, {
          algorithms: ['HS256'],
        });
      } catch {
        return next(new AppError(401, 'UNAUTHORIZED', 'Invalid or expired access token.'));
      }

      const user = await User.findById(decoded.sub);
      if (!user) {
        return next(new AppError(401, 'UNAUTHORIZED', 'Authenticated user no longer exists.'));
      }
      if (user.accountStatus !== 'active') {
        return next(new AppError(403, 'ACCOUNT_SUSPENDED', 'Account is suspended or inactive.'));
      }

      req.user = {
        id: user._id.toString(),
        email: user.email,
        displayName: user.displayName,
        avatarUrl: user.avatarUrl,
        role: user.role,
        accountStatus: user.accountStatus,
      };
      req.userDoc = user;
      return next();
    } catch (err) {
      return next(err);
    }
  };
}
