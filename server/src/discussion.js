import { Router } from 'express';
import mongoose from 'mongoose';

import { createOnce, readCreateId } from './create-once.js';
import { DiscussionRead, discussionTextLimit, DiscussionThread, User } from './models.js';

function organizer({ trip, auth }) {
  return String(trip.creator) === auth.userId;
}

function messageResponse(message) {
  return { id: String(message._id), authorName: message.authorName, text: message.text, createdAt: message.createdAt };
}

function threadResponse(thread) {
  return { ...messageResponse(thread), kind: thread.kind, pinned: thread.pinned, revision: thread.revision,
    lastActivityAt: thread.lastActivityAt, replyCount: thread.revision - 1 };
}

function validateMessage(req, res, next) {
  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
  const requestId = readCreateId(req.body?.requestId);
  if (!text || text.length > discussionTextLimit) {
    return res.status(400).json({ message: `Write between 1 and ${discussionTextLimit} characters.` });
  }
  if (!requestId) return res.status(400).json({ message: 'A valid save ID is required.' });
  res.locals.message = { text, requestId };
  next();
}

async function readVersions(trip, member) {
  const reads = await DiscussionRead.find({ trip, member }).select('thread revision -_id').lean();
  return new Map(reads.map((read) => [String(read.thread), read.revision]));
}

export function createDiscussion() {
  const router = Router();

  router.get('/', async (_req, res) => {
    const { trip, auth } = res.locals;
    const [threads, reads] = await Promise.all([
      DiscussionThread.find({ trip: trip._id }).select('-replies -createFingerprint -createRequestId')
        .sort({ pinned: -1, lastActivityAt: -1, _id: -1 }).lean(),
      readVersions(trip._id, auth.userId),
    ]);
    const items = threads.map((thread) => ({
      ...threadResponse(thread), text: thread.text.replace(/\s+/g, ' ').slice(0, 160),
      unread: thread.revision > (reads.get(String(thread._id)) ?? 0),
    }));
    res.json({ tripName: trip.name, timeZone: trip.timeZone, canAnnounce: organizer(res.locals), threads: items });
  });

  router.get('/unread', async (_req, res) => {
    const { trip, auth } = res.locals;
    const [threads, reads] = await Promise.all([
      DiscussionThread.find({ trip: trip._id }).select('revision').lean(), readVersions(trip._id, auth.userId),
    ]);
    res.json({ count: threads.filter((thread) => thread.revision > (reads.get(String(thread._id)) ?? 0)).length });
  });

  router.post('/', validateMessage, async (req, res) => {
    const { text, requestId } = res.locals.message;
    const { kind } = req.body;
    if (kind !== 'discussion' && kind !== 'announcement') {
      return res.status(400).json({ message: 'Choose a discussion or announcement.' });
    }
    if (kind === 'announcement' && !organizer(res.locals)) {
      return res.status(403).json({ message: 'Only the trip organizer can post announcements.' });
    }

    const { trip, auth } = res.locals;
    const author = await User.findById(auth.userId).select('name').lean();
    if (!author) return res.status(401).json({ message: 'Please sign in to continue.' });
    const date = new Date();
    const saved = await createOnce(DiscussionThread, { trip: trip._id, author: auth.userId }, requestId, { text, kind },
      (details) => DiscussionThread.create({ ...details, text, kind, authorName: author.name, createdAt: date, lastActivityAt: date }));
    res.status(saved.status).json(saved.record ? threadResponse(saved.record) : { message: saved.message });
  });

  router.param('threadId', async (_req, res, next, threadId) => {
    if (!mongoose.isObjectIdOrHexString(threadId)) return res.status(404).json({ message: 'This discussion is unavailable.' });
    const filter = { _id: threadId, trip: res.locals.trip._id };
    const thread = await DiscussionThread.findOne(filter).select('kind revision').lean();
    if (!thread) return res.status(404).json({ message: 'This discussion is unavailable.' });
    res.locals.thread = thread;
    res.locals.threadFilter = filter;
    next();
  });

  router.get('/:threadId', async (_req, res) => {
    const thread = await DiscussionThread.findOne(res.locals.threadFilter).lean();
    res.json({ ...threadResponse(thread), replies: thread.replies.map(messageResponse),
      timeZone: res.locals.trip.timeZone, canPin: thread.kind === 'announcement' && organizer(res.locals) });
  });

  router.post('/:threadId/replies', validateMessage, async (_req, res) => {
    const { text, requestId } = res.locals.message;
    const authorId = res.locals.auth.userId;
    const author = await User.findById(authorId).select('name').lean();
    if (!author) return res.status(401).json({ message: 'Please sign in to continue.' });

    const reply = { _id: new mongoose.Types.ObjectId(), author: authorId, authorName: author.name,
      text, requestId, createdAt: new Date() };
    const identity = { author: new mongoose.Types.ObjectId(authorId), requestId };
    // Keep the reply and its unread revision in the same atomic write.
    const saved = await DiscussionThread.updateOne({ ...res.locals.threadFilter, replies: { $not: { $elemMatch: identity } } },
      { $push: { replies: reply }, $inc: { revision: 1 }, $currentDate: { lastActivityAt: true } }, { runValidators: true });
    if (saved.modifiedCount) return res.status(201).json(messageResponse(reply));

    const existing = await DiscussionThread.findOne(res.locals.threadFilter, { replies: { $elemMatch: identity } }).lean();
    const previous = existing?.replies?.[0];
    if (previous?.text !== text) return res.status(409).json({ message: 'This save ID was already used with different details.' });
    res.json(messageResponse(previous));
  });

  router.put('/:threadId/pin', async (req, res) => {
    if (!organizer(res.locals)) return res.status(403).json({ message: 'Only the trip organizer can pin announcements.' });
    if (res.locals.thread.kind !== 'announcement' || typeof req.body?.pinned !== 'boolean') {
      return res.status(400).json({ message: 'Only announcements can be pinned or unpinned.' });
    }
    await DiscussionThread.updateOne(res.locals.threadFilter, { $set: { pinned: req.body.pinned } });
    res.sendStatus(204);
  });

  router.post('/:threadId/read', async (req, res) => {
    const { thread, trip, auth } = res.locals;
    const revision = req.body?.revision;
    if (!Number.isSafeInteger(revision) || revision < 1 || revision > thread.revision) {
      return res.status(400).json({ message: 'Open the discussion before marking it read.' });
    }
    const filter = { thread: thread._id, trip: trip._id, member: auth.userId };
    const changes = { $max: { revision } };
    try {
      await DiscussionRead.updateOne(filter, changes, { upsert: true });
    } catch (error) {
      if (error.code !== 11000) throw error;
      await DiscussionRead.updateOne(filter, changes);
    }
    res.sendStatus(204);
  });

  return router;
}
