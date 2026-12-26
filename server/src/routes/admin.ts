import { Router } from 'express';
import { database } from '../db.js';
import { allow, authenticate } from '../middleware/authenticate.js';

const router = Router();
router.use(authenticate, allow('admin', 'volunteer'));

router.get('/overview', async (req, res, next) => {
  try {
    const db = await database();
    const requests = db.collection('donationRequests');
    const users = db.collection('user');
    const funds = db.collection('funds');
    const [totalUsers, totalRequests, pendingRequests, inProgressRequests, completedRequests, totalFunds, recentRequests, dailyActivity] = await Promise.all([
      users.countDocuments({}),
      requests.countDocuments({}),
      requests.countDocuments({ status: 'pending' }),
      requests.countDocuments({ status: 'inprogress' }),
      requests.countDocuments({ status: 'done' }),
      funds.aggregate([{ $group: { _id: null, amount: { $sum: '$amount' }, count: { $sum: 1 } } }]).toArray(),
      requests.find({}, { projection: { requesterEmail: 0, donorEmail: 0 } }).sort({ createdAt: -1 }).limit(8).toArray(),
      requests.aggregate([
        { $match: { createdAt: { $gte: new Date(Date.now() - 6 * 24 * 60 * 60 * 1000) } } },
        { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } }, count: { $sum: 1 } } },
        { $sort: { _id: 1 } },
      ]).toArray(),
    ]);
    const fund = totalFunds[0] || { amount: 0, count: 0 };
    res.json({
      totals: { users: totalUsers, requests: totalRequests, pending: pendingRequests, inProgress: inProgressRequests, completed: completedRequests, funding: fund.amount, contributions: fund.count },
      recentRequests: recentRequests.map((row) => ({ ...row, id: row._id.toString(), _id: row._id.toString() })),
      dailyActivity: dailyActivity.map((row) => ({ date: row._id, count: row.count })),
      viewerRole: req.identity!.role,
    });
  } catch (error) { next(error); }
});

export default router;
