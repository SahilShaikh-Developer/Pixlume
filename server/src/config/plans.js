export function isProdTestModeActive(env) {
  return (
    env.APP_ENV === 'production' &&
    Boolean(env.RAZORPAY_PROD_TEST_MODE_ENABLED) &&
    !env.COMMERCIAL_PRICING_APPROVED &&
    !env.PRO_CHECKOUT_ENABLED &&
    typeof env.RAZORPAY_KEY_ID === 'string' &&
    env.RAZORPAY_KEY_ID.startsWith('rzp_test_')
  );
}

export function isUserInProdTestAllowlist(userId, env) {
  if (!userId || !isProdTestModeActive(env)) return false;
  const allowlist = Array.isArray(env.razorpayProdTestAllowlistUserIds)
    ? env.razorpayProdTestAllowlistUserIds
    : [];
  const normalized = userId.toString().trim().toLowerCase();
  return allowlist.includes(normalized);
}

export function getPlansConfig(env) {
  const isCheckoutAllowed =
    Boolean(env.PRO_CHECKOUT_ENABLED) &&
    (env.APP_ENV !== 'production' ||
      (Boolean(env.COMMERCIAL_PRICING_APPROVED) &&
        !env.RAZORPAY_PROD_TEST_MODE_ENABLED &&
        !String(env.RAZORPAY_KEY_ID || '').startsWith('rzp_test_')));
  const hideUnapprovedProdPricing = env.APP_ENV === 'production' && !env.COMMERCIAL_PRICING_APPROVED;

  return {
    checkoutEnabled: isCheckoutAllowed,
    creditCosts: {
      background_removal: env.CREDIT_COST_BG_REMOVAL,
      resize: env.CREDIT_COST_TRANSFORM,
      compress: env.CREDIT_COST_TRANSFORM,
      filter: env.CREDIT_COST_TRANSFORM,
      format_convert: env.CREDIT_COST_TRANSFORM,
    },
    free: {
      code: 'free',
      name: 'Free Plan',
      tagline: 'Starter',
      pricePaise: 0,
      currency: env.PRO_PLAN_CURRENCY,
      monthlyCredits: env.FREE_PLAN_MONTHLY_CREDITS,
      features: [
        `${env.FREE_PLAN_MONTHLY_CREDITS} monthly AI background removal credits`,
        `Max ${env.MAX_UPLOAD_SIZE_MB} MB & ${env.MAX_UPLOAD_MEGAPIXELS} MP image uploads`,
        'Unlimited Resize, Compress, Filters & Format Converter',
        'Personal My Images cloud history',
      ],
    },
    pro: {
      code: 'pro',
      name: 'Pro Plan',
      tagline: 'Studio Tier · 30-Day Pass',
      pricePaise: hideUnapprovedProdPricing ? null : env.PRO_PLAN_PRICE_PAISE,
      currency: env.PRO_PLAN_CURRENCY,
      isPriceConfirmed: Boolean(env.COMMERCIAL_PRICING_APPROVED),
      priceLabel: env.COMMERCIAL_PRICING_APPROVED
        ? `₹${Math.round(env.PRO_PLAN_PRICE_PAISE / 100)}`
        : hideUnapprovedProdPricing
          ? 'Pricing Pending'
          : `₹${Math.round(env.PRO_PLAN_PRICE_PAISE / 100)} (Test Placeholder)`,
      durationDays: 30,
      manualRenewalOnly: true,
      monthlyCredits: env.PRO_PLAN_MONTHLY_CREDITS,
      features: [
        `${env.PRO_PLAN_MONTHLY_CREDITS} AI background removal credits per 30-day pass`,
        `Full-resolution uploads up to ${env.MAX_UPLOAD_SIZE_MB} MB / ${env.MAX_UPLOAD_MEGAPIXELS} MP`,
        'Full access to all 5 Cloudinary & ClearBackdrop tools',
        'Manual 30-day renewal — zero auto-recurring charges',
      ],
    },
  };
}
