import { Router } from 'express';
import mongoose from 'mongoose';

import { createOnce, readCreateId } from './create-once.js';
import { isCalendarDate } from './dates.js';
import { Activity } from './models.js';

function readActivity(body, trip) {
  const title = typeof body?.title === 'string' ? body.title.trim() : '';
  const location = typeof body?.location === 'string' ? body.location.trim() : '';
  const notes = typeof body?.notes === 'string' ? body.notes.trim() : '';
  const { date, time } = body ?? {};

  if (!title || title.length > 120 || !location || location.length > 160) {
    return { message: 'Enter a title and a location.' };
  }
  if (!isCalendarDate(date) || date < trip.startDate || date > trip.endDate) {
    return { message: 'Choose an activity date within the trip dates.' };
  }
  if (typeof time !== 'string' || time.length !== 5 || !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
    return { message: 'Enter a valid time in 24-hour HH:MM format.' };
  }
  if ((body.notes !== undefined && typeof body.notes !== 'string') || notes.length > 1000) {
    return { message: 'Enter notes of up to 1000 characters.' };
  }

  return { activity: { title, location, notes, date, time } };
}

function activityResponse(activity) {
  const { title, location, notes, date, time, version } = activity;
  return { id: String(activity._id), title, location, notes, date, time, version };
}

async function activityConflict(res) {
  if (await Activity.exists(res.locals.activityFilter)) {
    return res.status(409).json({ message: 'Another member updated this activity. Load the latest version and try again.' });
  }
  return res.status(404).json({ message: 'This activity is unavailable.' });
}

export function createItinerary() {
  const router = Router();

  router.get('/', async (_req, res) => {
    const trip = res.locals.trip;
    const activities = await Activity.find({ trip: trip._id, deletedAt: null }).sort({ date: 1, time: 1, _id: 1 }).lean();
    res.json({
      trip: { name: trip.name, startDate: trip.startDate, endDate: trip.endDate, timeZone: trip.timeZone },
      activities: activities.map(activityResponse),
    });
  });

  router.post('/', async (req, res) => {
    const trip = res.locals.trip;
    const result = readActivity(req.body, trip);
    if (result.message) return res.status(400).json({ message: result.message });
    const requestId = readCreateId(req.body?.requestId);
    if (requestId === null) return res.status(400).json({ message: 'A valid save ID is required.' });

    const scope = { trip: trip._id, createdBy: res.locals.auth.userId };
    const saved = await createOnce(Activity, scope, requestId, result.activity,
      (details) => Activity.create({ ...result.activity, ...scope, ...details }));
    if (saved.record?.deletedAt) return res.status(410).json({ message: 'This activity was deleted. Start a new activity to add it again.' });
    res.status(saved.status).json(saved.record ? activityResponse(saved.record) : { message: saved.message });
  });

  router.use('/:activityId', (req, res, next) => {
    const { activityId } = req.params;
    if (!mongoose.isObjectIdOrHexString(activityId)) {
      return res.status(404).json({ message: 'This activity is unavailable.' });
    }
    res.locals.activityFilter = { _id: activityId, trip: res.locals.trip._id, deletedAt: null };
    const version = req.body?.version;
    if (!Number.isSafeInteger(version) || version < 0) {
      return res.status(400).json({ message: 'Load the activity before editing or deleting it.' });
    }
    res.locals.version = version;
    next();
  });

  router.put('/:activityId', async (req, res) => {
    const result = readActivity(req.body, res.locals.trip);
    if (result.message) return res.status(400).json({ message: result.message });

    const activity = await Activity.findOneAndUpdate(
      { ...res.locals.activityFilter, version: res.locals.version },
      { $set: result.activity, $inc: { version: 1 } },
      { returnDocument: 'after', runValidators: true },
    ).lean();
    if (!activity) return activityConflict(res);
    res.json(activityResponse(activity));
  });

  router.delete('/:activityId', async (_req, res) => {
    const target = { ...res.locals.activityFilter, version: res.locals.version };
    // Retain the create receipt without the activity content so a delayed retry cannot restore it.
    const result = await Activity.updateOne(target, {
      $set: { deletedAt: new Date() }, $unset: { title: 1, location: 1, notes: 1, date: 1, time: 1 },
    });
    if (!result.modifiedCount && !await Activity.exists({ ...target, deletedAt: { $type: 'date' } })) {
      return activityConflict(res);
    }
    res.sendStatus(204);
  });

  return router;
}
