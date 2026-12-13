import mongoose from 'mongoose';

const { Schema, model } = mongoose;

const userSchema = new Schema({
  name: { type: String, required: true, maxlength: 80 },
  email: { type: String, required: true, unique: true, maxlength: 254 },
  passwordHash: { type: String, required: true, select: false },
});

const sessionSchema = new Schema({
  _id: { type: String, required: true },
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  expiresAt: { type: Date, required: true, expires: 0 },
});

const tripSchema = new Schema({
  name: { type: String, required: true, maxlength: 120 },
  destination: { type: String, required: true, maxlength: 160 },
  startDate: { type: String, required: true },
  endDate: { type: String, required: true },
  timeZone: { type: String, default: 'Asia/Kolkata' },
  budgetPaise: { type: Number, required: true, min: 1, validate: Number.isSafeInteger },
  creator: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  createRequestId: String,
  createFingerprint: String,
  members: [{ type: Schema.Types.ObjectId, ref: 'User' }],
  inviteCode: { type: String, required: true, unique: true },
}, { timestamps: true });

tripSchema.index({ members: 1, createdAt: -1 });
tripSchema.index({ creator: 1, createRequestId: 1 }, {
  unique: true, partialFilterExpression: { createRequestId: { $type: 'string' } },
});

const activitySchema = new Schema({
  trip: { type: Schema.Types.ObjectId, ref: 'Trip', required: true },
  title: { type: String, required: true, maxlength: 120 },
  date: { type: String, required: true },
  time: { type: String, required: true },
  location: { type: String, required: true, maxlength: 160 },
  notes: { type: String, default: '', maxlength: 1000 },
  version: { type: Number, required: true, default: 0 },
  createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  createRequestId: String,
  createFingerprint: String,
  deletedAt: Date,
}, { timestamps: true });

activitySchema.index({ trip: 1, date: 1, time: 1, _id: 1 });
activitySchema.index({ trip: 1, createdBy: 1, createRequestId: 1 }, {
  unique: true, partialFilterExpression: { createRequestId: { $type: 'string' } },
});

const memberId = { type: Schema.Types.ObjectId, ref: 'User', required: true };
const paise = { type: Number, required: true, min: 1, validate: Number.isSafeInteger };
const recordFields = {
  recordedBy: memberId,
  recordedAt: { type: Date, required: true },
  requestId: { type: String, required: true },
  fingerprint: { type: String, required: true },
  amountPaise: paise,
};

const expenseSchema = new Schema({
  ...recordFields,
  description: { type: String, required: true, maxlength: 160 },
  date: { type: String, required: true },
  payerId: memberId,
  shares: [{
    _id: false,
    memberId,
    amountPaise: { ...paise, min: 0 },
  }],
});

const repaymentSchema = new Schema({ ...recordFields, fromId: memberId, toId: memberId });

const ledgerSchema = new Schema({
  _id: { type: Schema.Types.ObjectId, ref: 'Trip', required: true },
  revision: { type: Number, required: true },
  expenses: [expenseSchema],
  repayments: [repaymentSchema],
});

const photoSchema = new Schema({
  trip: { type: Schema.Types.ObjectId, ref: 'Trip', required: true },
  uploader: memberId,
  day: { type: String, required: true },
  storageId: { type: String, required: true },
  thumbnailId: { type: String, required: true },
  uploadId: { type: String, required: true },
  fingerprint: { type: String, required: true },
}, { timestamps: true });

photoSchema.index({ trip: 1, uploader: 1, uploadId: 1 }, { unique: true });
photoSchema.index({ trip: 1, day: 1, _id: 1 });

export const discussionTextLimit = 2000;
const discussionMessage = {
  author: memberId,
  authorName: { type: String, required: true },
  text: { type: String, required: true, maxlength: discussionTextLimit },
  createdAt: { type: Date, required: true },
};

const discussionReplySchema = new Schema({ ...discussionMessage, requestId: { type: String, required: true } });
const discussionThreadSchema = new Schema({
  ...discussionMessage,
  trip: { type: Schema.Types.ObjectId, ref: 'Trip', required: true },
  kind: { type: String, enum: ['discussion', 'announcement'], required: true },
  pinned: { type: Boolean, default: false },
  revision: { type: Number, default: 1 },
  lastActivityAt: { type: Date, required: true },
  createRequestId: { type: String, required: true },
  createFingerprint: { type: String, required: true },
  replies: [discussionReplySchema],
});

discussionThreadSchema.index({ trip: 1, pinned: -1, lastActivityAt: -1, _id: -1 });
discussionThreadSchema.index({ trip: 1, author: 1, createRequestId: 1 }, { unique: true });

const discussionReadSchema = new Schema({
  trip: { type: Schema.Types.ObjectId, ref: 'Trip', required: true },
  thread: { type: Schema.Types.ObjectId, ref: 'DiscussionThread', required: true },
  member: memberId,
  revision: { type: Number, required: true },
});

discussionReadSchema.index({ trip: 1, member: 1, thread: 1 }, { unique: true });

export const User = model('User', userSchema);
export const Session = model('Session', sessionSchema);
export const Trip = model('Trip', tripSchema);
export const Activity = model('Activity', activitySchema);
export const Ledger = model('Ledger', ledgerSchema);
export const Photo = model('Photo', photoSchema);
export const DiscussionThread = model('DiscussionThread', discussionThreadSchema);
export const DiscussionRead = model('DiscussionRead', discussionReadSchema);

export async function initModels() {
  await Promise.all([User.init(), Session.init(), Trip.init(), Activity.init(), Ledger.init(), Photo.init(),
    DiscussionThread.init(), DiscussionRead.init()]);
}
