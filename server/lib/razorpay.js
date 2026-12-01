// Razorpay payments (one-time payments, no auto-renewal).
//  1. The server creates an "order" for a plan at the plan's real price.
//  2. The website opens Razorpay's checkout for that order.
//  3. After paying, Razorpay gives the website a signature. We check it here before
//     giving the plan. Razorpay's webhook is a second, independent confirmation.
// Local testing can use RAZORPAY_MOCK=1, which fakes the whole thing (never in production).
import crypto from 'crypto';
import { config } from './config.js';
import { AppError } from './errors.js';

const hmac = (secret, text) => crypto.createHmac('sha256', secret).update(text).digest('hex');

function safeEqual(a, b) {
  const x = Buffer.from(String(a || ''));
  const y = Buffer.from(String(b || ''));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

const MOCK_SECRET = 'mock-secret-for-local-testing';

export async function createOrder({ amountPaise, receipt, notes }) {
  if (config.razorpay.mock) {
    return { id: `order_mock_${crypto.randomBytes(7).toString('hex')}`, amount: amountPaise, currency: 'INR', keyId: 'rzp_mock' };
  }
  const { keyId, keySecret } = config.razorpay;
  const response = await fetch('https://api.razorpay.com/v1/orders', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`,
    },
    body: JSON.stringify({ amount: amountPaise, currency: 'INR', receipt: String(receipt).slice(0, 40), notes }),
    signal: AbortSignal.timeout(10000),
  }).catch(() => null);
  if (!response || !response.ok) {
    if (response) console.error('Razorpay order failed:', response.status, await response.text().catch(() => ''));
    throw new AppError(502, 'PAYMENT_PROVIDER_ERROR', 'We could not start the payment. Please try again in a moment.');
  }
  const order = await response.json();
  return { id: order.id, amount: order.amount, currency: order.currency, keyId };
}

// Did Razorpay really confirm this payment for this order?
export function verifyCheckoutSignature(orderId, paymentId, signature) {
  const secret = config.razorpay.mock ? MOCK_SECRET : config.razorpay.keySecret;
  if (!secret) return false;
  return safeEqual(hmac(secret, `${orderId}|${paymentId}`), signature);
}

// Is this webhook really from Razorpay? (signature is over the raw request body)
export function verifyWebhookSignature(rawBody, signature) {
  const secret = config.razorpay.webhookSecret;
  if (!secret || !rawBody) return false;
  return safeEqual(hmac(secret, rawBody), signature);
}

// Local testing only: the signature the mock checkout would produce
export function mockSignature(orderId, paymentId) {
  return hmac(MOCK_SECRET, `${orderId}|${paymentId}`);
}
