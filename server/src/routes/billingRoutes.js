import { Router } from 'express';
import { validateRequest } from '../middleware/validateMiddleware.js';
import {
  createOrderBodySchema,
  creditTransactionsQuerySchema,
  paymentHistoryQuerySchema,
  verifyPaymentBodySchema,
} from '../validators/billingValidators.js';

export function createBillingRouter({ billingController, authMiddleware }) {
  const router = Router();

  router.get('/subscriptions/plans', billingController.getPlans);
  router.get('/subscriptions/current', authMiddleware, billingController.getCurrentSubscription);

  router.post(
    '/payments/orders',
    authMiddleware,
    validateRequest({ body: createOrderBodySchema }),
    billingController.createOrder
  );
  router.post(
    '/payments/verify',
    authMiddleware,
    validateRequest({ body: verifyPaymentBodySchema }),
    billingController.verifyPayment
  );
  router.get(
    '/payments/history',
    authMiddleware,
    validateRequest({ query: paymentHistoryQuerySchema }),
    billingController.getPaymentHistory
  );

  router.get('/credits/balance', authMiddleware, billingController.getCreditBalance);
  router.get(
    '/credits/transactions',
    authMiddleware,
    validateRequest({ query: creditTransactionsQuerySchema }),
    billingController.listCreditTransactions
  );

  return router;
}
