import { Router } from 'express';
import { z } from 'zod';
import { database } from '../db.js';
import { allow, authenticate } from '../middleware/authenticate.js';

const router = Router();
const contentId = 'homepage';
const defaults = {
  heroTitle: 'Be there for someone’s next chapter.',
  heroDescription: 'A clear path from a blood request to a helping hand. Find a donor, answer a call or simply be ready.',
  contactEmail: 'hello@lifeline.example',
  contactPhone: '+880 1700-000000',
};
const input = z.object({
  heroTitle: z.string().trim().min(8).max(120),
  heroDescription: z.string().trim().min(20).max(300),
  contactEmail: z.string().email().max(160),
  contactPhone: z.string().trim().min(7).max(32),
});

router.get('/', async (_req, res, next) => {
  try {
    const collection = (await database()).collection<any>('siteContent');
    // Read the previous release's string _id as well as the new stable key.
    const row = await collection.findOne({ $or: [{ key: contentId }, { _id: contentId }] });
    res.json({ ...defaults, ...(row || {}) });
  } catch (error) { next(error); }
});

router.patch('/', authenticate, allow('admin'), async (req, res, next) => {
  try {
    const parsed = input.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please review the homepage content.', details: parsed.error.flatten() });
      return;
    }
    const updatedAt = new Date();
    const collection = (await database()).collection<any>('siteContent');
    const existing = await collection.findOne({ $or: [{ key: contentId }, { _id: contentId }] });
    await collection.updateOne(
      existing ? { _id: existing._id } : { key: contentId },
      { $set: { ...parsed.data, key: contentId, updatedAt } },
      { upsert: !existing },
    );
    res.json({ ...parsed.data, updatedAt });
  } catch (error) { next(error); }
});

export default router;
