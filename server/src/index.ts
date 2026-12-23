
import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmetImport from 'helmet';
import rateLimit from 'express-rate-limit';
import Stripe from 'stripe';
import { toNodeHandler } from 'better-auth/node';

import { auth } from './auth.js';
import { database } from './db.js';
import donations from './routes/donations.js';
import users from './routes/users.js';
import funds from './routes/funds.js';
import payments from './routes/payments.js';
import content from './routes/content.js';
import { trustedClientOrigins } from './config.js';

// Helmet TypeScript compatibility
type HelmetFactory = (
  options?: {
    crossOriginResourcePolicy?: {
      policy: 'cross-origin' | 'same-origin' | 'same-site';
    };
  }
) => express.RequestHandler;

const createHelmetMiddleware =
  helmetImport as unknown as HelmetFactory;

const app = express();

app.disable('x-powered-by');

// Security headers
app.use(
  createHelmetMiddleware({
    crossOriginResourcePolicy: {
      policy: 'cross-origin'
    }
  })
);

// CORS configuration
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || trustedClientOrigins.includes(origin)) {
        return callback(null, true);
      }

      callback(new Error('Origin not allowed by CORS'));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization']
  })
);

// Better Auth consumes its own request body.
// Mount it before express.json().
app.all('/api/auth/*', toNodeHandler(auth));

// Stripe webhook
app.post(
  '/api/payments/webhook',
  express.raw({ type: 'application/json' }),
  async (req, res) => {
    try {
      const secret = process.env.STRIPE_WEBHOOK_SECRET;
      const stripeKey = process.env.STRIPE_SECRET_KEY;

      if (!secret || !stripeKey) {
        return res
          .status(503)
          .send('Payment webhook is not configured');
      }

      const stripe = new Stripe(stripeKey);

      const event = stripe.webhooks.constructEvent(
        req.body as Buffer,
        req.get('stripe-signature') || '',
        secret
      );

      if (event.type === 'checkout.session.completed') {
        const session = event.data.object as Stripe.Checkout.Session;

        const amount = Number(session.metadata?.amount);
        const email = session.metadata?.email;

        if (amount > 0 && email) {
          await (
            await database()
          )
            .collection('funds')
            .updateOne(
              { stripeSessionId: session.id },
              {
                $setOnInsert: {
                  stripeSessionId: session.id,
                  name: session.metadata?.name || email,
                  amount,
                  currency: 'BDT',
                  createdAt: new Date()
                }
              },
              { upsert: true }
            );
        }
      }

      res.json({ received: true });

    } catch (err) {
      console.error(
        'Stripe webhook rejected:',
        err instanceof Error ? err.message : 'unknown error'
      );

      res.status(400).send('Invalid webhook signature');
    }
  }
);

// JSON body parser
app.use(express.json({ limit: '128kb' }));

// API routes
app.use('/api/donations', donations);
app.use('/api/users', users);
app.use('/api/funds', funds);
app.use('/api/content', content);
app.use('/api/payments', payments);

// Health check
app.get('/api/health', async (_req, res) => {
  try {
    await database();

    res.json({
      status: 'ok',
      service: 'lifeline-api'
    });

  } catch {
    res.status(503).json({
      status: 'database_unavailable'
    });
  }
});

// 404 handler
app.use((_req, res) => {
  res.status(404).json({
    error: 'Not found'
  });
});

// Global error handler
app.use(
  (
    err: unknown,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction
  ) => {
    console.error(err);

    res.status(500).json({
      error: 'Something went wrong. Please try again.'
    });
  }
);

// Start server
const port = Number(process.env.PORT || 4000);

app.listen(port, () => {
  console.log(`Lifeline API listening on port ${port}`);
});
