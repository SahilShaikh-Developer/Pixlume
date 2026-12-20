import { z } from 'zod';

export const createOrderBodySchema = z
  .object({
    planCode: z.literal('pro'),
  })
  .strict();

export const verifyPaymentBodySchema = z
  .object({
    razorpayOrderId: z.string().trim().min(1).max(128),
    razorpayPaymentId: z.string().trim().min(1).max(128),
    razorpaySignature: z.string().trim().min(1).max(256),
  })
  .strict();

export const paymentHistoryQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  mode: z.enum(['all', 'test', 'live']).optional(),
});

export const creditTransactionsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  type: z
    .enum([
      'all',
      'signup_grant',
      'monthly_reset',
      'plan_upgrade',
      'plan_downgrade_expiry',
      'debit',
      'refund_on_failure',
    ])
    .default('all'),
});
