import { hashPassword, verifyPassword } from 'better-auth/crypto';
import { ObjectId } from 'mongodb';
import { auth } from './auth.js';
import { database } from './db.js';

let bootstrapPromise: Promise<void> | undefined;

export function ensureBootstrapAdmin(): Promise<void> {
  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || '';
  if (!email && !password) return Promise.resolve();
  if (!email || !password) return Promise.reject(new Error('ADMIN_EMAIL and ADMIN_PASSWORD must both be configured.'));
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return Promise.reject(new Error('ADMIN_EMAIL must be a valid email address.'));
  if (password.length < 12) return Promise.reject(new Error('ADMIN_PASSWORD must be at least 12 characters.'));

  bootstrapPromise ??= provisionAdmin(email, password).catch((error: unknown) => {
    bootstrapPromise = undefined;
    throw error;
  });
  return bootstrapPromise;
}

async function provisionAdmin(email: string, password: string): Promise<void> {
  const db = await database();
  const users = db.collection('user');
  let user = await users.findOne({ email });

  if (!user) {
    try {
      await auth.api.signUpEmail({
        body: {
          name: (process.env.ADMIN_NAME || '').trim() || 'Lifeline Administrator',
          email,
          password,
        },
      });
    } catch (error) {
      user = await users.findOne({ email });
      if (!user) throw error;
    }
    user = await users.findOne({ email });
  }

  if (!user?._id || !(user._id instanceof ObjectId)) {
    throw new Error('The configured Admin account could not be loaded from MongoDB.');
  }

  const now = new Date();
  await users.updateOne(
    { _id: user._id },
    { $set: { role: 'admin', status: 'active', updatedAt: now } },
  );

  const accounts = db.collection('account');
  const credentials = await accounts.findOne({ userId: user._id, providerId: 'credential' });
  const matches = typeof credentials?.password === 'string'
    ? await verifyPassword({ hash: credentials.password, password })
    : false;

  if (!matches) {
    const passwordHash = await hashPassword(password);
    await accounts.updateOne(
      { userId: user._id, providerId: 'credential' },
      {
        $set: { accountId: user._id.toHexString(), password: passwordHash, updatedAt: now },
        $setOnInsert: { createdAt: now },
      },
      { upsert: true },
    );
  }

  console.info(`Lifeline administrator is ready: ${email}`);
}
