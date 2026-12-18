import { Router } from 'express';
import { validateRequest } from '../middleware/validateMiddleware.js';
import { googleAuthBodySchema, logoutBodySchema } from '../validators/authValidators.js';

export function createAuthRouter({ authController, authMiddleware, authLimiter }) {
  const router = Router();

  router.get('/csrf', authController.getCsrf);
  router.post(
    '/google',
    authLimiter,
    validateRequest({ body: googleAuthBodySchema }),
    authController.googleLogin
  );
  router.post('/refresh', authLimiter, authController.refresh);
  router.post('/logout', validateRequest({ body: logoutBodySchema }), authController.logout);
  router.get('/me', authMiddleware, authController.me);

  return router;
}
