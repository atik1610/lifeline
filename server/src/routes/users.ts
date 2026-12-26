import { Router } from 'express';
import { ObjectId } from 'mongodb';
import { z } from 'zod';
import { database } from '../db.js';
import { allow, authenticate } from '../middleware/authenticate.js';

const router = Router();
const bloodGroups = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const;

router.get('/search', async (req, res, next) => {
  try {
    const query: Record<string, unknown> = { role: 'donor', $or: [{ status: 'active' }, { status: { $exists: false } }] };
    for (const key of ['bloodGroup', 'district', 'upazila']) {
      const value = req.query[key];
      if (typeof value === 'string' && value.trim()) query[key] = value.trim();
    }
    const users = await (await database()).collection('user')
      .find(query, { projection: { name: 1, image: 1, avatar: 1, bloodGroup: 1, district: 1, upazila: 1 } })
      .sort({ name: 1 }).limit(100).toArray();
    res.json(users.map((user) => ({
      id: user._id.toString(), name: user.name, avatar: user.avatar || user.image || '',
      bloodGroup: user.bloodGroup || '', district: user.district || '', upazila: user.upazila || '',
    })));
  } catch (error) { next(error); }
});

router.get('/me', authenticate, allow('donor', 'volunteer', 'admin'), async (req, res) => {
  res.json(req.identity);
});

router.patch('/me/profile', authenticate, allow('donor', 'volunteer', 'admin'), async (req, res, next) => {
  try {
    const profile = z.object({
      name: z.string().trim().min(2).max(100),
      bloodGroup: z.enum(bloodGroups),
      district: z.string().trim().min(1).max(80),
      upazila: z.string().trim().min(1).max(100),
      avatar: z.string().url().max(500).optional().or(z.literal('')),
    }).safeParse(req.body);
    if (!profile.success) {
      res.status(400).json({ error: 'Please check your profile information.', details: profile.error.flatten() });
      return;
    }
    const userId = new ObjectId(req.identity!.id);
    await (await database()).collection('user').updateOne(
      { _id: userId },
      { $set: { ...profile.data, image: profile.data.avatar || '', updatedAt: new Date() } },
    );
    res.json({ ...req.identity, ...profile.data });
  } catch (error) { next(error); }
});

router.get('/', authenticate, allow('admin'), async (req, res, next) => {
  try {
    const status = typeof req.query.status === 'string' ? req.query.status : 'all';
    const query: Record<string, unknown> = {};
    if (status === 'active') query.$or = [{ status: 'active' }, { status: { $exists: false } }];
    else if (status === 'blocked') query.status = 'blocked';
    const users = await (await database()).collection('user')
      .find(query, { projection: { name: 1, email: 1, image: 1, avatar: 1, role: 1, status: 1, bloodGroup: 1, district: 1, upazila: 1, createdAt: 1 } })
      .sort({ createdAt: -1 }).limit(500).toArray();
    res.json(users.map((user) => ({
      id: user._id.toString(), name: user.name, email: user.email,
      avatar: user.avatar || user.image || '', role: user.role || 'donor', status: user.status || 'active',
      bloodGroup: user.bloodGroup || '', district: user.district || '', upazila: user.upazila || '', createdAt: user.createdAt,
    })));
  } catch (error) { next(error); }
});

router.patch('/:id/role', authenticate, allow('admin'), async (req, res, next) => {
  try {
    const userId = req.params.id;
    const parsed = z.object({ role: z.enum(['donor', 'volunteer', 'admin']) }).safeParse(req.body);
    if (!parsed.success || !userId || !ObjectId.isValid(userId)) {
      res.status(400).json({ error: 'Invalid role update.' });
      return;
    }
    if (userId === req.identity!.id && parsed.data.role !== 'admin') {
      res.status(409).json({ error: 'You cannot remove your own Admin access.' });
      return;
    }
    const db = await database();
    if (parsed.data.role !== 'admin') {
      const target = await db.collection('user').findOne({ _id: new ObjectId(userId), role: 'admin', $or: [{ status: 'active' }, { status: { $exists: false } }] });
      if (target) {
        const activeAdmins = await db.collection('user').countDocuments({ role: 'admin', $or: [{ status: 'active' }, { status: { $exists: false } }] });
        if (activeAdmins <= 1) {
          res.status(409).json({ error: 'The last active administrator cannot be demoted.' });
          return;
        }
      }
    }
    const result = await db.collection('user').updateOne(
      { _id: new ObjectId(userId) },
      { $set: { role: parsed.data.role, updatedAt: new Date() } },
    );
    if (!result.matchedCount) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    res.json({ ok: true, role: parsed.data.role });
  } catch (error) { next(error); }
});

router.patch('/:id/status', authenticate, allow('admin'), async (req, res, next) => {
  try {
    const userId = req.params.id;
    const parsed = z.object({ status: z.enum(['active', 'blocked']) }).safeParse(req.body);
    if (!parsed.success || !userId || !ObjectId.isValid(userId)) {
      res.status(400).json({ error: 'Invalid account status.' });
      return;
    }
    if (userId === req.identity!.id && parsed.data.status === 'blocked') {
      res.status(409).json({ error: 'You cannot block your own account.' });
      return;
    }
    const db = await database();
    if (parsed.data.status === 'blocked') {
      const target = await db.collection('user').findOne({ _id: new ObjectId(userId), role: 'admin', $or: [{ status: 'active' }, { status: { $exists: false } }] });
      if (target) {
        const activeAdmins = await db.collection('user').countDocuments({ role: 'admin', $or: [{ status: 'active' }, { status: { $exists: false } }] });
        if (activeAdmins <= 1) {
          res.status(409).json({ error: 'The last active administrator cannot be blocked.' });
          return;
        }
      }
    }
    const result = await db.collection('user').updateOne(
      { _id: new ObjectId(userId) },
      { $set: { status: parsed.data.status, updatedAt: new Date() } },
    );
    if (!result.matchedCount) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    res.json({ ok: true, status: parsed.data.status });
  } catch (error) { next(error); }
});

export default router;
