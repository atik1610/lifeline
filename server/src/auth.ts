import { betterAuth } from 'better-auth';
import { mongodbAdapter } from '@better-auth/mongo-adapter';
import { jwt } from 'better-auth/plugins';
import { authDatabase } from './db.js';
import { trustedClientOrigins } from './config.js';

const baseURL = (process.env.BETTER_AUTH_URL || 'http://localhost:4000').replace(/\/$/, '');
const secret = process.env.BETTER_AUTH_SECRET;
if (!secret || secret.length < 32) {
  throw new Error('BETTER_AUTH_SECRET must be configured with at least 32 characters.');
}

export const auth = betterAuth({
  appName: 'Lifeline',
  baseURL,
  secret,
  database: mongodbAdapter(authDatabase()),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    requireEmailVerification: false,
  },
  user: {
    additionalFields: {
      role: { type: 'string', required: false, defaultValue: 'donor', input: false },
      status: { type: 'string', required: false, defaultValue: 'active', input: false },
      bloodGroup: { type: 'string', required: false, input: true },
      district: { type: 'string', required: false, input: true },
      upazila: { type: 'string', required: false, input: true },
      avatar: { type: 'string', required: false, input: true },
    },
  },
  session: {
    expiresIn: 60 * 60 * 24 * 14,
    updateAge: 60 * 60 * 24,
  },
  plugins: [
    jwt({
      jwt: {
        expirationTime: '15m',
        definePayload: ({ user }) => ({
          sub: user.id,
          email: user.email,
          role: user.role,
          status: user.status,
        }),
      },
    }),
  ],
  trustedOrigins: trustedClientOrigins,
});
