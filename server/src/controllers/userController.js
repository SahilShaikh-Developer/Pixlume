import { sendSuccess } from '../utils/errors.js';

export function buildUserController({ userService }) {
  return {
    async getProfile(req, res, next) {
      try {
        const user = await userService.getProfile(req.user.id);
        return sendSuccess(res, { data: { user } });
      } catch (err) {
        return next(err);
      }
    },

    async updateProfile(req, res, next) {
      try {
        const user = await userService.updateProfile(req.user.id, req.body);
        return sendSuccess(res, { data: { user } });
      } catch (err) {
        return next(err);
      }
    },

    async getDashboardSummary(req, res, next) {
      try {
        const data = await userService.getDashboardSummary(req.userDoc);
        return sendSuccess(res, { data });
      } catch (err) {
        return next(err);
      }
    },
  };
}
