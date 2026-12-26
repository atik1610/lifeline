import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { authenticate, allow } from '../middleware/authenticate.js';
import { appUrl } from '../config.js';
import { getStripeClient, recordPaidCheckoutSession, stripeCurrency, stripePaymentsReady } from '../stripe-service.js';

const router = Router();
const MIN_AMOUNT_TAKA = 100;
const MAX_AMOUNT_TAKA = 1_000_000;

// Safe, non-secret frontend capability check. Never return the Stripe secret key.
router.get('/config', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json({ enabled: stripePaymentsReady(), currency: stripeCurrency() });
});

router.post('/checkout', rateLimit({ windowMs: 15 * 60 * 1000, limit: 8, standardHeaders: 'draft-8', legacyHeaders: false }), authenticate, allow('donor', 'volunteer', 'admin'), async (req, res, next) => {
  try {
    if (!stripePaymentsReady()) {
      res.status(503).json({ error: 'Online contributions are not configured yet. Please try again later.' });
      return;
    }

    const parsed = z.object({ amount: z.number().int().min(MIN_AMOUNT_TAKA).max(MAX_AMOUNT_TAKA) }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: `Choose an amount between ৳${MIN_AMOUNT_TAKA.toLocaleString('en-US')} and ৳${MAX_AMOUNT_TAKA.toLocaleString('en-US')}.` });
      return;
    }

    const identity = req.identity!;
    const amountTaka = parsed.data.amount;
    const session = await getStripeClient().checkout.sessions.create({
      mode: 'payment',
      submit_type: 'donate',
      customer_email: identity.email,
      client_reference_id: identity.id,
      line_items: [{
        quantity: 1,
        price_data: {
          currency: 'bdt',
          unit_amount: amountTaka * 100,
          product_data: {
            name: 'Lifeline community contribution',
            description: 'A voluntary contribution to support the Lifeline community.',
          },
        },
      }],
      metadata: {
        userId: identity.id,
        userEmail: identity.email,
        userName: identity.name,
        amountTaka: String(amountTaka),
      },
      payment_intent_data: {
        metadata: {
          userId: identity.id,
          contributionType: 'lifeline-community-fund',
        },
      },
      success_url: `${appUrl}/dashboard/funding?payment=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${appUrl}/dashboard/funding?payment=cancelled`,
    });

    if (!session.url) {
      res.status(502).json({ error: 'Stripe did not return a secure Checkout URL. Please try again.' });
      return;
    }
    res.json({ url: session.url, sessionId: session.id });
  } catch (error) {
    next(error);
  }
});

// The signed-in user can only inspect a Checkout Session created for their own account.
// This is also a safe fallback if the browser returns before the webhook has been processed.
router.get('/session/:sessionId', authenticate, allow('donor', 'volunteer', 'admin'), async (req, res, next) => {
  try {
    if (!stripePaymentsReady()) {
      res.status(503).json({ error: 'Payment verification is not configured.' });
      return;
    }

    const sessionId = String(req.params.sessionId || '');
    if (!/^cs_(test|live)_[A-Za-z0-9]+$/.test(sessionId)) {
      res.status(400).json({ error: 'The Checkout Session ID is invalid.' });
      return;
    }

    const session = await getStripeClient().checkout.sessions.retrieve(sessionId);
    const ownerId = session.metadata?.userId || session.client_reference_id;
    if (ownerId !== req.identity!.id) {
      res.status(404).json({ error: 'The payment session could not be found for this account.' });
      return;
    }

    const recorded = session.payment_status === 'paid'
      ? await recordPaidCheckoutSession(session)
      : false;

    res.setHeader('Cache-Control', 'no-store');
    res.json({
      status: session.status,
      paymentStatus: session.payment_status,
      paid: session.payment_status === 'paid' && recorded,
      amount: session.amount_total === null ? null : session.amount_total / 100,
      currency: session.currency?.toUpperCase() || stripeCurrency(),
    });
  } catch (error) {
    next(error);
  }
});

export default router;
