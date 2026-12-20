import { envConfig } from '../config/env.js';

const RAZORPAY_CHECKOUT_SRC = 'https://checkout.razorpay.com/v1/checkout.js';
let scriptLoadPromise = null;

export function loadRazorpayCheckoutScript() {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(new Error('Razorpay Checkout requires a browser environment.'));
  }

  if (window.Razorpay) {
    return Promise.resolve(window.Razorpay);
  }

  if (scriptLoadPromise) {
    return scriptLoadPromise;
  }

  scriptLoadPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${RAZORPAY_CHECKOUT_SRC}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve(window.Razorpay), { once: true });
      existing.addEventListener('error', () => {
        scriptLoadPromise = null;
        reject(new Error('Unable to load Razorpay Checkout script.'));
      }, { once: true });
      return;
    }

    const script = document.createElement('script');
    script.src = RAZORPAY_CHECKOUT_SRC;
    script.async = true;
    script.onload = () => {
      if (window.Razorpay) {
        resolve(window.Razorpay);
      } else {
        scriptLoadPromise = null;
        reject(new Error('Razorpay Checkout SDK did not initialize properly.'));
      }
    };
    script.onerror = () => {
      scriptLoadPromise = null;
      reject(new Error('Failed to load Razorpay Checkout from https://checkout.razorpay.com.'));
    };
    document.body.appendChild(script);
  });

  return scriptLoadPromise;
}

export async function openRazorpayTestCheckout(
  order,
  { onSuccess, onFailure, onDismiss, allowProductionTestMode = false } = {}
) {
  if (!order?.razorpayKeyId || !order?.orderId) {
    const err = new Error('Incomplete Razorpay order response.');
    err.code = 'INVALID_ORDER';
    throw err;
  }

  const keyId = String(order.razorpayKeyId);
  const isTestKey = keyId.startsWith('rzp_test_');
  const isAuthorizedProdTestOrder =
    Boolean(allowProductionTestMode) &&
    order.isProductionTestMode === true &&
    order.environmentMode === 'test';

  if (envConfig.isProd) {
    if (isAuthorizedProdTestOrder) {
      if (!isTestKey) {
        const err = new Error(
          'Only Razorpay Test Mode keys (rzp_test_*) are allowed in production test mode.'
        );
        err.code = 'RAZORPAY_TEST_MODE_ONLY';
        throw err;
      }
    } else if (isTestKey) {
      const err = new Error('Razorpay Test Mode keys are forbidden in production.');
      err.code = 'SECURITY_ERROR';
      throw err;
    }
  } else if (!isTestKey) {
    const err = new Error('Only Razorpay Test Mode keys (rzp_test_*) are allowed before live production approval.');
    err.code = 'RAZORPAY_TEST_MODE_ONLY';
    throw err;
  }

  const RazorpayCtor = await loadRazorpayCheckoutScript();
  const instance = new RazorpayCtor({
    key: order.razorpayKeyId,
    amount: order.amountPaise,
    currency: order.currency || 'INR',
    name: envConfig.appName || 'Pixlume',
    description: isAuthorizedProdTestOrder
      ? 'Pro Plan · 30-Day Pass (TEST MODE - NO REAL PAYMENT)'
      : 'Pro Plan · 30-Day Pass (Manual Renewal)',
    order_id: order.orderId,
    prefill: order.prefill || {},
    theme: {
      color: '#D5FF40',
    },
    modal: {
      ondismiss: () => {
        onDismiss?.();
      },
    },
    handler: async (rzpResponse) => {
      await onSuccess?.(rzpResponse);
    },
  });

  instance.on('payment.failed', (failureEvt) => {
    const desc =
      failureEvt?.error?.description ||
      failureEvt?.error?.reason ||
      'Razorpay test payment failed.';
    onFailure?.({ code: 'PAYMENT_FAILED', message: desc });
  });

  instance.open();
  return instance;
}
