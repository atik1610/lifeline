import Stripe from 'stripe';
import { database } from './db.js';

const CURRENCY = 'bdt';
const MIN_AMOUNT_TAKA = 100;
const MAX_AMOUNT_TAKA = 1_000_000;

let stripe: Stripe | undefined;

export function getStripeClient(): Stripe {
  const secretKey = process.env.STRIPE_SECRET_KEY?.trim();
  if (!secretKey) throw new Error('Stripe is not configured. Add STRIPE_SECRET_KEY to the backend environment.');
  stripe ??= new Stripe(secretKey);
  return stripe;
}

/** Payments are considered enabled only when both Checkout and webhook verification are configured. */
export function stripePaymentsReady(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY?.trim() && process.env.STRIPE_WEBHOOK_SECRET?.trim());
}

export function stripeCurrency(): string {
  return CURRENCY.toUpperCase();
}

/**
 * Persist a contribution only from a Stripe-retrieved or signature-verified Checkout Session.
 * A unique stripeSessionId index makes webhook retries and return-page reconciliation idempotent.
 */
export async function recordPaidCheckoutSession(session: Stripe.Checkout.Session): Promise<boolean> {
  if (session.mode !== 'payment' || session.payment_status !== 'paid' || session.currency !== CURRENCY) {
    return false;
  }

  const amountMinor = session.amount_total;
  const amountTaka = amountMinor === null ? NaN : amountMinor / 100;
  const userId = session.metadata?.userId || session.client_reference_id || '';
  const email = session.metadata?.userEmail || session.customer_details?.email || session.customer_email || '';

  if (
    !Number.isSafeInteger(amountMinor) ||
    !Number.isInteger(amountTaka) ||
    amountTaka < MIN_AMOUNT_TAKA ||
    amountTaka > MAX_AMOUNT_TAKA ||
    !userId ||
    !email
  ) {
    return false;
  }

  const name = session.metadata?.userName || session.customer_details?.name || email;
  const paymentIntentId = typeof session.payment_intent === 'string'
    ? session.payment_intent
    : session.payment_intent?.id || null;

  await (await database()).collection('funds').updateOne(
    { stripeSessionId: session.id },
    {
      $setOnInsert: {
        stripeSessionId: session.id,
        stripePaymentIntentId: paymentIntentId,
        userId,
        name,
        email,
        amount: amountTaka,
        currency: 'BDT',
        status: 'verified',
        createdAt: new Date(session.created * 1000),
      },
    },
    { upsert: true },
  );

  return true;
}
