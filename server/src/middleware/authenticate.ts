import type { NextFunction, Request, Response } from 'express';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { ObjectId } from 'mongodb';
import { database } from '../db.js';

type Identity = {
  id: string;
  email: string;
  name: string;
  role: 'donor' | 'volunteer' | 'admin';
  status: 'active' | 'blocked';
  bloodGroup: string;
  district: string;
  upazila: string;
  avatar: string;
};

declare global {
  namespace Express {
    interface Request {
      identity?: Identity;
    }
  }
}

let jwks: ReturnType<typeof createRemoteJWKSet> | undefined;

export async function authenticate(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const token = req.headers.authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
    if (!token) {
      res.status(401).json({ error: 'Please sign in to continue.', code: 'AUTH_REQUIRED' });
      return;
    }

    const issuer = (process.env.BETTER_AUTH_URL || 'http://localhost:4000').replace(/\/$/, '');
    jwks ??= createRemoteJWKSet(new URL(`${issuer}/api/auth/jwks`));
    const { payload } = await jwtVerify(token, jwks, { issuer, audience: issuer });

    if (typeof payload.sub !== 'string' || !ObjectId.isValid(payload.sub)) {
      res.status(401).json({ error: 'Your session is invalid. Please sign in again.', code: 'INVALID_SESSION' });
      return;
    }

    const user = await (await database()).collection('user').findOne({ _id: new ObjectId(payload.sub) });
    if (!user) {
      res.status(401).json({ error: 'Your account could not be found. Please sign in again.', code: 'USER_NOT_FOUND' });
      return;
    }

    req.identity = {
      id: user._id.toString(),
      email: String(user.email || ''),
      name: String(user.name || ''),
      role: (['admin', 'volunteer'].includes(user.role) ? user.role : 'donor') as Identity['role'],
      status: user.status === 'blocked' ? 'blocked' : 'active',
      bloodGroup: String(user.bloodGroup || ''),
      district: String(user.district || ''),
      upazila: String(user.upazila || ''),
      avatar: String(user.avatar || user.image || ''),
    };
    next();
  } catch {
    res.status(401).json({ error: 'Your session has expired. Please sign in again.', code: 'SESSION_EXPIRED' });
  }
}

export function allow(...roles: Array<Identity['role']>) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.identity) {
      res.status(401).json({ error: 'Please sign in to continue.', code: 'AUTH_REQUIRED' });
      return;
    }
    if (req.identity.status === 'blocked') {
      res.status(403).json({ error: 'This account is currently blocked. Contact a Lifeline administrator.', code: 'ACCOUNT_BLOCKED' });
      return;
    }
    if (roles.length && !roles.includes(req.identity.role)) {
      res.status(403).json({ error: 'You do not have permission to perform this action.', code: 'FORBIDDEN' });
      return;
    }
    next();
  };
}
