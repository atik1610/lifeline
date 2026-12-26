import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import Stripe from 'stripe';
import { toNodeHandler } from 'better-auth/node';

import { auth } from './auth.js';
import { database } from './db.js';
import { ensureBootstrapAdmin } from './admin-bootstrap.js';
import { trustedClientOrigins } from './config.js';
import donations from './routes/donations.js';
import users from './routes/users.js';
import funds from './routes/funds.js';
import payments from './routes/payments.js';
import content from './routes/content.js';
import admin from './routes/admin.js';
import { getStripeClient, recordPaidCheckoutSession, stripePaymentsReady } from './stripe-service.js';

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  contentSecurityPolicy: false,
}));

app.use(cors({
  origin(origin, callback) {
    if (!origin || trustedClientOrigins.includes(origin.replace(/\/$/, ''))) {
      callback(null, true);
      return;
    }
    callback(new Error('This origin is not allowed to access Lifeline.'));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}));

app.get('/api/health', async (_req, res) => {
  try {
    const db = await database();
    await db.command({ ping: 1 });
    res.json({ status: 'ok', service: 'lifeline-api', database: 'connected' });
  } catch {
    res.status(503).json({ status: 'unavailable', service: 'lifeline-api', database: 'disconnected' });
  }
});

// Stripe webhook must be mounted before express.json() and before Admin bootstrap.
// A payment webhook must still be processable if Admin provisioning is temporarily unavailable.
app.post('/api/payments/webhook', express.raw({ type: 'application/json' }), async (req, res) => {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (!stripePaymentsReady() || !webhookSecret) {
    res.status(503).send('Payment webhook is not configured.');
    return;
  }

  let event: Stripe.Event;
  try {
    event = getStripeClient().webhooks.constructEvent(
      req.body as Buffer,
      req.get('stripe-signature') || '',
      webhookSecret,
    );
  } catch (error) {
    console.error('Stripe webhook signature verification failed:', error instanceof Error ? error.message : 'unknown error');
    res.status(400).send('Invalid payment webhook signature.');
    return;
  }

  try {
    if (event.type === 'checkout.session.completed' || event.type === 'checkout.session.async_payment_succeeded') {
      const session = event.data.object as Stripe.Checkout.Session;
      await recordPaidCheckoutSession(session);
    }
    res.json({ received: true });
  } catch (error) {
    // Return 5xx on database failures so Stripe retries delivery. A 4xx would stop retries.
    console.error('Stripe webhook processing failed:', error instanceof Error ? error.message : 'unknown error');
    res.status(500).send('Webhook processing failed. Stripe may retry this event.');
  }
});

// The backend provisions the configured Admin before authentication or protected APIs run.
app.use(async (_req, res, next) => {
  try {
    await ensureBootstrapAdmin();
    next();
  } catch (error) {
    console.error('Admin bootstrap failed:', error instanceof Error ? error.message : 'unknown error');
    res.status(503).json({ error: 'Admin account setup is not ready. Check the private backend environment variables.' });
  }
});

app.use('/api/auth', rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 80,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many sign-in attempts. Please try again in a few minutes.' },
}));

// Better Auth handles its own request parsing and cookie/session endpoints.
app.all('/api/auth/*', toNodeHandler(auth));

app.use(express.json({ limit: '256kb' }));
app.use('/api/donations', donations);
app.use('/api/users', users);
app.use('/api/funds', funds);
app.use('/api/content', content);
app.use('/api/payments', payments);
app.use('/api/admin', admin);

app.get('/api/public/summary', async (_req, res, next) => {
  try {
    const db = await database();
    const [donors, requests, completed, fundsTotal] = await Promise.all([
      db.collection('user').countDocuments({ role: 'donor', status: 'active' }),
      db.collection('donationRequests').countDocuments({}),
      db.collection('donationRequests').countDocuments({ status: 'done' }),
      db.collection('funds').aggregate([{ $group: { _id: null, amount: { $sum: '$amount' } } }]).toArray(),
    ]);
    res.json({ donors, requests, completed, funding: fundsTotal[0]?.amount || 0 });
  } catch (error) { next(error); }
});

app.use((_req, res) => {
  res.status(404).json({ error: 'The requested API endpoint does not exist.' });
});

app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  const message = error instanceof Error ? error.message : 'Unknown server error';
  console.error('Lifeline API error:', message);
  if (res.headersSent) return;
  if (message.includes('origin is not allowed')) {
    res.status(403).json({ error: 'This website is not allowed to access the API.' });
    return;
  }
  res.status(500).json({ error: 'The server could not complete this request. Please try again.' });
});

export default app;
