import { randomBytes } from 'node:crypto';
import { Router } from 'express';
import mongoose from 'mongoose';

import { createAlbum } from './album.js';
import { createOnce, readCreateId } from './create-once.js';
import { isCalendarDate } from './dates.js';
import { createDiscussion } from './discussion.js';
import { createExpenses } from './expenses.js';
import { createItinerary } from './itinerary.js';
import { Trip } from './models.js';

function readTrip(body) {
  const name = typeof body?.name === 'string' ? body.name.trim() : '';
  const destination = typeof body?.destination === 'string' ? body.destination.trim() : '';
  const { startDate, endDate, budgetPaise } = body ?? {};
  if (!name || name.length > 120 || !destination || destination.length > 160) {
    return { message: 'Enter a trip name and destination.' };
  }
  if (!isCalendarDate(startDate) || !isCalendarDate(endDate) || endDate < startDate) {
    return { message: 'Choose valid dates with the end date on or after the start date.' };
  }
  if (!Number.isSafeInteger(budgetPaise) || budgetPaise <= 0) {
    return { message: 'Enter a positive budget in whole paise.' };
  }
  return { trip: { name, destination, startDate, endDate, budgetPaise } };
}

function tripSummary(trip) {
  const { name, destination, startDate, endDate, budgetPaise } = trip;
  return { id: String(trip._id), name, destination, startDate, endDate, budgetPaise };
}

async function createTrip(trip, userId) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const inviteCode = randomBytes(8).toString('hex').toUpperCase();
    try {
      return await Trip.create({ ...trip, inviteCode, creator: userId, members: [userId] });
    } catch (error) {
      if (error.code !== 11000 || !error.keyPattern?.inviteCode || attempt === 2) throw error;
    }
  }
}

export function createTrips(requireAuth, photoStorage) {
  const router = Router();
  router.use(requireAuth);

  router.get('/', async (_req, res) => {
    const trips = await Trip.find({ members: res.locals.auth.userId })
      .select('name destination startDate endDate budgetPaise').sort({ createdAt: -1, _id: -1 }).lean();
    res.json(trips.map(tripSummary));
  });

  router.post('/', async (req, res) => {
    const result = readTrip(req.body);
    if (result.message) return res.status(400).json({ message: result.message });
    const requestId = readCreateId(req.body?.requestId);
    if (requestId === null) return res.status(400).json({ message: 'A valid save ID is required.' });

    const creator = res.locals.auth.userId;
    const saved = await createOnce(Trip, { creator }, requestId, result.trip,
      (details) => createTrip({ ...result.trip, ...details }, creator));
    res.status(saved.status).json(saved.record ? tripSummary(saved.record) : { message: saved.message });
  });

  router.post('/join', async (req, res) => {
    const inviteCode = typeof req.body?.inviteCode === 'string' ? req.body.inviteCode.trim().toUpperCase() : '';
    if (!/^[A-F0-9]{16}$/.test(inviteCode)) {
      return res.status(400).json({ message: 'Enter a valid 16-character invite code.' });
    }

    const trip = await Trip.findOneAndUpdate({ inviteCode }, { $addToSet: { members: res.locals.auth.userId } },
      { returnDocument: 'after', timestamps: false }).lean();
    if (!trip) return res.status(404).json({ message: 'That invite code does not match a trip.' });

    res.json(tripSummary(trip));
  });

  router.param('id', async (_req, res, next, id) => {
    const trip = mongoose.isObjectIdOrHexString(id) && await Trip.findOne({ _id: id, members: res.locals.auth.userId })
      .exec();
    if (!trip) return res.status(404).json({ message: 'This trip is unavailable.' });
    res.locals.trip = trip;
    next();
  });

  router.use('/:id/itinerary', createItinerary());
  router.use('/:id/expenses', createExpenses());
  router.use('/:id/album', createAlbum(photoStorage));
  router.use('/:id/discussion', createDiscussion());

  router.get('/:id', async (_req, res) => {
    const trip = await res.locals.trip.populate('members', 'name');
    res.json({
      ...tripSummary(trip),
      inviteCode: trip.inviteCode,
      creatorId: String(trip.creator),
      members: trip.members.map((member) => ({ id: String(member._id), name: member.name })),
    });
  });

  return router;
}
