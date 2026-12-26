import { Router } from 'express';
import { ObjectId } from 'mongodb';
import { z } from 'zod';
import { database } from '../db.js';
import { allow, authenticate } from '../middleware/authenticate.js';

const router = Router();
const bloodGroups = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const;
const requestInput = z.object({
  recipientName: z.string().trim().min(2).max(100),
  district: z.string().trim().min(1).max(80),
  upazila: z.string().trim().min(1).max(100),
  hospital: z.string().trim().min(2).max(160),
  address: z.string().trim().min(3).max(240),
  bloodGroup: z.enum(bloodGroups),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  message: z.string().trim().min(5).max(1200),
});

function serialize(row: Record<string, unknown>) {
  const id = row._id instanceof ObjectId ? row._id.toHexString() : String(row._id || '');
  return { ...row, id, _id: id };
}

function getNeededAt(date: string, time: string): Date | null {
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  const day = Number(date.slice(8, 10));
  if (![year, month, day].every(Number.isFinite)) return null;
  const calendarDay = new Date(Date.UTC(year, month - 1, day));
  if (calendarDay.getUTCFullYear() !== year || calendarDay.getUTCMonth() !== month - 1 || calendarDay.getUTCDate() !== day) return null;
  const value = new Date(`${date}T${time}:00+06:00`);
  return Number.isNaN(value.getTime()) ? null : value;
}

router.get('/public', async (_req, res, next) => {
  try {
    const rows = await (await database()).collection('donationRequests')
      .find({ status: 'pending' }, { projection: { requesterEmail: 0, donorEmail: 0 } })
      .sort({ neededAt: 1, createdAt: -1 })
      .limit(100)
      .toArray();
    res.json(rows.map((row) => serialize(row as Record<string, unknown>)));
  } catch (error) { next(error); }
});

router.get('/', authenticate, allow('donor', 'volunteer', 'admin'), async (req, res, next) => {
  try {
    const db = await database();
    const query: Record<string, unknown> = {};
    if (req.identity!.role === 'donor') {
      query.$or = [
        { requesterEmail: req.identity!.email },
        { donorEmail: req.identity!.email },
      ];
    }
    if (typeof req.query.status === 'string' && ['pending', 'inprogress', 'done', 'canceled'].includes(req.query.status)) {
      query.status = req.query.status;
    }
    const rows = await db.collection('donationRequests').find(query).sort({ createdAt: -1 }).limit(300).toArray();
    res.json(rows.map((row) => serialize(row as Record<string, unknown>)));
  } catch (error) { next(error); }
});

router.post('/', authenticate, allow('donor', 'volunteer', 'admin'), async (req, res, next) => {
  try {
    const parsed = requestInput.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please review the request details.', details: parsed.error.flatten() });
      return;
    }
    const neededAt = getNeededAt(parsed.data.date, parsed.data.time);
    if (!neededAt) {
      res.status(400).json({ error: 'Please enter a valid date and time.' });
      return;
    }
    if (neededAt.getTime() < Date.now() - 60 * 60 * 1000) {
      res.status(400).json({ error: 'The required date and time must be in the future.' });
      return;
    }
    const now = new Date();
    const document = {
      ...parsed.data,
      requesterName: req.identity!.name,
      requesterEmail: req.identity!.email,
      status: 'pending',
      neededAt,
      donorName: null,
      donorEmail: null,
      createdAt: now,
      updatedAt: now,
    };
    const result = await (await database()).collection('donationRequests').insertOne(document);
    res.status(201).json(serialize({ _id: result.insertedId, ...document }));
  } catch (error) { next(error); }
});

router.get('/:id', async (req, res, next) => {
  try {
    if (!ObjectId.isValid(req.params.id)) {
      res.status(404).json({ error: 'Request not found.' });
      return;
    }
    const row = await (await database()).collection('donationRequests').findOne({ _id: new ObjectId(req.params.id) });
    if (!row) {
      res.status(404).json({ error: 'Request not found.' });
      return;
    }
    const { requesterEmail: _requesterEmail, donorEmail: _donorEmail, ...publicRow } = row;
    res.json(serialize(publicRow as Record<string, unknown>));
  } catch (error) { next(error); }
});

router.post('/:id/donate', authenticate, allow('donor', 'volunteer', 'admin'), async (req, res, next) => {
  try {
    const requestId = req.params.id;
    if (!requestId || !ObjectId.isValid(requestId)) {
      res.status(404).json({ error: 'Request not found.' });
      return;
    }
    const id = new ObjectId(requestId);
    const collection = (await database()).collection('donationRequests');
    const result = await collection.findOneAndUpdate(
      { _id: id, status: 'pending', requesterEmail: { $ne: req.identity!.email } },
      { $set: { status: 'inprogress', donorName: req.identity!.name, donorEmail: req.identity!.email, updatedAt: new Date() } },
      { returnDocument: 'after' },
    );
    if (!result) {
      const exists = await collection.findOne({ _id: id });
      if (!exists) res.status(404).json({ error: 'Request not found.' });
      else if (exists.requesterEmail === req.identity!.email) res.status(409).json({ error: 'You cannot accept your own request.' });
      else res.status(409).json({ error: 'This request is no longer available.' });
      return;
    }
    res.json(serialize(result as Record<string, unknown>));
  } catch (error) { next(error); }
});

router.patch('/:id/status', authenticate, allow('donor', 'volunteer', 'admin'), async (req, res, next) => {
  try {
    const requestId = req.params.id;
    const parsed = z.object({ status: z.enum(['done', 'canceled']) }).safeParse(req.body);
    if (!parsed.success || !requestId || !ObjectId.isValid(requestId)) {
      res.status(400).json({ error: 'Invalid request status.' });
      return;
    }
    const collection = (await database()).collection('donationRequests');
    const id = new ObjectId(requestId);
    const existing = await collection.findOne({ _id: id });
    if (!existing) {
      res.status(404).json({ error: 'Request not found.' });
      return;
    }

    const identity = req.identity!;
    const isAdmin = identity.role === 'admin';
    const isOwner = existing.requesterEmail === identity.email;
    const isAcceptedDonor = existing.donorEmail === identity.email;
    const isVolunteer = identity.role === 'volunteer';

    if (!isAdmin && !isOwner && !isAcceptedDonor && !isVolunteer) {
      res.status(403).json({ error: 'You cannot update this request.' });
      return;
    }
    if (!isAdmin) {
      if (parsed.data.status === 'canceled' && !isOwner && !isAcceptedDonor && !isVolunteer) {
        res.status(403).json({ error: 'You cannot cancel this request.' });
        return;
      }
      if (parsed.data.status === 'done' && !isAcceptedDonor && !isVolunteer) {
        res.status(403).json({ error: 'Only the assigned donor or a volunteer can complete this request.' });
        return;
      }
      if (existing.status !== 'inprogress' && !(parsed.data.status === 'canceled' && isOwner && existing.status === 'pending')) {
        res.status(409).json({ error: 'This request cannot move to that status.' });
        return;
      }
    }

    const updated = await collection.findOneAndUpdate(
      { _id: id, status: existing.status },
      { $set: { status: parsed.data.status, updatedAt: new Date() } },
      { returnDocument: 'after' },
    );
    if (!updated) {
      res.status(409).json({ error: 'This request was updated by someone else. Refresh and try again.' });
      return;
    }
    res.json(serialize(updated as Record<string, unknown>));
  } catch (error) { next(error); }
});

router.put('/:id', authenticate, allow('donor', 'admin'), async (req, res, next) => {
  try {
    const requestId = req.params.id;
    if (!requestId || !ObjectId.isValid(requestId)) {
      res.status(404).json({ error: 'Request not found.' });
      return;
    }
    const parsed = requestInput.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please review the request details.', details: parsed.error.flatten() });
      return;
    }
    const id = new ObjectId(requestId);
    const query: Record<string, unknown> = { _id: id, status: 'pending' };
    if (req.identity!.role !== 'admin') query.requesterEmail = req.identity!.email;
    const neededAt = getNeededAt(parsed.data.date, parsed.data.time);
    if (!neededAt || neededAt.getTime() < Date.now() - 60 * 60 * 1000) {
      res.status(400).json({ error: 'The required date and time must be valid and in the future.' });
      return;
    }
    const result = await (await database()).collection('donationRequests').findOneAndUpdate(
      query,
      { $set: { ...parsed.data, neededAt, updatedAt: new Date() } },
      { returnDocument: 'after' },
    );
    if (!result) {
      res.status(404).json({ error: 'This pending request could not be found or edited.' });
      return;
    }
    res.json(serialize(result as Record<string, unknown>));
  } catch (error) { next(error); }
});

router.delete('/:id', authenticate, allow('donor', 'admin'), async (req, res, next) => {
  try {
    const requestId = req.params.id;
    if (!requestId || !ObjectId.isValid(requestId)) {
      res.status(404).json({ error: 'Request not found.' });
      return;
    }
    const query: Record<string, unknown> = { _id: new ObjectId(requestId) };
    if (req.identity!.role !== 'admin') {
      query.requesterEmail = req.identity!.email;
      query.status = { $in: ['pending', 'canceled'] };
    }
    const result = await (await database()).collection('donationRequests').deleteOne(query);
    if (!result.deletedCount) {
      res.status(409).json({ error: 'This request cannot be deleted. Only your pending or canceled requests can be removed.' });
      return;
    }
    res.json({ ok: true, id: requestId });
  } catch (error) { next(error); }
});

export default router;
