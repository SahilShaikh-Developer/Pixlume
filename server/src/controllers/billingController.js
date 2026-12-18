import { sendSuccess } from '../utils/errors.js';
import { getCreditTransactions, syncSubscriptionAndCredits } from '../services/creditService.js';

export function buildBillingController({ env, razorpayService }) {
  return {
    getPlans(_req, res) {
      const data = razorpayService.getPlansPublicCatalog();
      return sendSuccess(res, { data });
    },

    async getCurrentSubscription(req, res, next) {
      try {
        const subscription = await razorpayService.getCurrentSubscription(req.user.id);
        return sendSuccess(res, { data: { subscription } });
      } catch (err) {
        return next(err);
      }
    },

    async createOrder(req, res, next) {
      try {
        const data = await razorpayService.createProOrder(req.userDoc);
        return sendSuccess(res, { statusCode: 201, data });
      } catch (err) {
        return next(err);
      }
    },

    async verifyPayment(req, res, next) {
      try {
        const data = await razorpayService.verifyClientCheckout({
          userId: req.user.id,
          ...req.body,
        });
        return sendSuccess(res, {
          statusCode: 200,
          message: 'Payment verified and Pro 30-day pass activated',
          data,
        });
      } catch (err) {
        return next(err);
      }
    },

    async handleWebhook(req, res, next) {
      try {
        const data = await razorpayService.ingestWebhook({
          eventId: req.get('x-razorpay-event-id'),
          rawBodyBuffer: req.body,
          signature: req.get('x-razorpay-signature'),
        });
        return res.status(200).json(data);
      } catch (err) {
        return next(err);
      }
    },

    async getPaymentHistory(req, res, next) {
      try {
        const result = await razorpayService.getPaymentHistory(req.user.id, req.query);
        return sendSuccess(res, {
          data: { payments: result.payments },
          meta: result.meta,
        });
      } catch (err) {
        return next(err);
      }
    },

    async getCreditBalance(req, res, next) {
      try {
        const { credits } = await syncSubscriptionAndCredits(req.userDoc._id, env);
        return sendSuccess(res, {
          data: {
            planCode: credits.planCode,
            availableCredits: credits.availableCredits,
            monthlyAllowance: credits.monthlyAllowance,
            usedCreditsThisPeriod: credits.usedCreditsThisPeriod,
            lifetimeCreditsUsed: credits.lifetimeCreditsUsed,
            periodStart: credits.periodStart,
            periodEnd: credits.periodEnd,
          },
        });
      } catch (err) {
        return next(err);
      }
    },

    async listCreditTransactions(req, res, next) {
      try {
        const result = await getCreditTransactions(req.userDoc._id, req.query);
        return sendSuccess(res, {
          data: { transactions: result.transactions },
          meta: result.meta,
        });
      } catch (err) {
        return next(err);
      }
    },
  };
}
