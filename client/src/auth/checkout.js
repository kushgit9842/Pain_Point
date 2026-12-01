// Buying a plan: ask our server for an order, let the person pay in Razorpay's window,
// then have our server confirm the payment. Resolves with the updated account, or null
// if the person closed the window. Throws an Error with a friendly message on problems.
import { apiFetch } from './session';
import { loadScript } from './loadScript';
import { track } from '../utils/analytics';

async function post(path, body) {
  const r = await apiFetch(path, { method: 'POST', body: JSON.stringify(body) });
  const data = await r.json().catch(() => null);
  if (!r.ok) {
    const error = new Error(data?.error || 'Something went wrong. Please try again.');
    error.code = data?.code;
    throw error;
  }
  return data;
}

export async function buyPlan(planId) {
  track('checkout_started', { plan: planId });
  const order = await post('/api/billing/order', { plan: planId });

  const confirm = async (paymentId, signature) => {
    const result = await post('/api/billing/verify', { orderId: order.orderId, paymentId, signature });
    track('payment_success', { plan: planId });
    return result.user;
  };

  // Local testing: no real payment window, use the test details the server made up
  if (order.mock) return confirm(order.mockPaymentId, order.mockSignature);

  try {
    await loadScript('https://checkout.razorpay.com/v1/checkout.js');
  } catch {
    throw new Error('The payment window could not load. Check your connection and try again.');
  }

  return new Promise((resolve, reject) => {
    const checkout = new window.Razorpay({
      key: order.keyId,
      order_id: order.orderId,
      amount: order.amount,
      currency: order.currency,
      name: 'Midway',
      description: `${order.planName} plan`,
      prefill: { name: order.name, email: order.email },
      theme: { color: '#2563eb' },
      handler: (response) => {
        confirm(response.razorpay_payment_id, response.razorpay_signature).then(resolve, reject);
      },
      modal: { ondismiss: () => { track('checkout_closed', { plan: planId }); resolve(null); } },
    });
    checkout.on('payment.failed', () => track('payment_failed', { plan: planId }));
    checkout.open();
  });
}
