import { Router } from 'express';
import { z } from 'zod';
import { database } from '../db.js';
import { allow, authenticate } from '../middleware/authenticate.js';

const router = Router();
const contentId = 'homepage';
type ContentRecord = { _id: string; heroTitle: string; heroDescription: string; contactEmail: string; contactPhone: string; updatedAt?: Date };
const defaults = {
  heroTitle: 'Be there for someone’s next chapter.',
  heroDescription: 'A clear path from a blood request to a helping hand. Find a donor, answer a call or simply be ready.',
  contactEmail: 'hello@lifeline.example',
  contactPhone: '+880 1700-000000',
};
const contentInput = z.object({
  heroTitle: z.string().min(8).max(120),
  heroDescription: z.string().min(20).max(300),
  contactEmail: z.string().email().max(160),
  contactPhone: z.string().min(7).max(32),
});

router.get('/', async (_req, res, next) => {
  try {
    const row = await (await database()).collection<ContentRecord>('siteContent').findOne({ _id: contentId });
    res.json({ ...defaults, ...(row || {}) });
  } catch (error) { next(error); }
});

router.patch('/', authenticate, allow('admin'), async (req, res, next) => {
  try {
    const parsed = contentInput.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Check the home page content fields.' });
    const updatedAt = new Date();
    await (await database()).collection<ContentRecord>('siteContent').updateOne(
      { _id: contentId },
      { $set: { ...parsed.data, updatedAt } },
      { upsert: true },
    );
    res.json({ ...parsed.data, updatedAt });
  } catch (error) { next(error); }
});

export default router;
