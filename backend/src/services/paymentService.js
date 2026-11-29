const Stripe = require('stripe');

/**
 * Creates a sandbox payment intent via Stripe Test Mode when STRIPE_SECRET_KEY
 * is configured, or returns a deterministic sandbox reference for local/CI tests.
 */
async function createSandboxPaymentIntent({ amount, bookingId, paymentMethod }) {
  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount) || numericAmount < 0) {
    const err = new Error('Invalid payment amount');
    err.statusCode = 400;
    throw err;
  }

  const secretKey = process.env.STRIPE_SECRET_KEY;
  if (secretKey && secretKey.trim()) {
    const stripe = new Stripe(secretKey.trim());
    const params = {
      amount: Math.round(numericAmount * 100),
      currency: 'bdt',
      metadata: { booking_id: bookingId },
    };
    if (typeof paymentMethod === 'string' && paymentMethod.trim()) {
      const trimmedMethod = paymentMethod.trim();
      params.payment_method =
        trimmedMethod === 'stripe_sandbox' ? 'pm_card_visa' : trimmedMethod;
    }
    const intent = await stripe.paymentIntents.create(params);
    return {
      transaction_ref: intent.id,
      status: intent.status || 'succeeded',
    };
  }

  const normalizedId = String(bookingId || 'booking').replace(/[^a-zA-Z0-9_-]/g, '');
  return {
    transaction_ref: `pi_test_${normalizedId}`,
    status: 'succeeded',
  };
}

module.exports = {
  createSandboxPaymentIntent,
};
