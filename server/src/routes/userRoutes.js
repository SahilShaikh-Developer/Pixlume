import { Router } from 'express';
import { validateRequest } from '../middleware/validateMiddleware.js';
import { updateProfileBodySchema } from '../validators/authValidators.js';

export function createUserRouter({ userController, authMiddleware }) {
  const router = Router();

  router.get('/users/profile', authMiddleware, userController.getProfile);
  router.patch(
    '/users/profile',
    authMiddleware,
    validateRequest({ body: updateProfileBodySchema }),
    userController.updateProfile
  );
  router.get('/dashboard/summary', authMiddleware, userController.getDashboardSummary);

  return router;
}
