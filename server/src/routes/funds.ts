import { Router } from 'express';
import { database } from '../db.js';
import { allow, authenticate } from '../middleware/authenticate.js';

const router = Router();
router.get('/', authenticate, allow('admin', 'volunteer'), async (_req, res, next) => {
  try {
    const rows = await (await database()).collection('funds').find({}, { projection: { stripeSessionId: 0 } }).sort({ createdAt: -1 }).limit(250).toArray();
    res.json(rows.map((row) => ({ ...row, id: row._id.toString(), _id: row._id.toString() })));
  } catch (error) { next(error); }
});
export default router;
