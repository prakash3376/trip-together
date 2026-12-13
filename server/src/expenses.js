import { createHash } from 'node:crypto';
import { Router } from 'express';
import mongoose from 'mongoose';

import { getBalances, getSpending, splitPaise } from './balances.js';
import { isCalendarDate } from './dates.js';
import { Ledger } from './models.js';

const emptyLedger = { expenses: [], repayments: [] };

function readAmount(body) {
  return Number.isSafeInteger(body?.amountPaise) && body.amountPaise > 0 ? body.amountPaise : null;
}

function memberId(value, members) {
  const id = typeof value === 'string' ? value.toLowerCase() : '';
  return members.has(id) ? id : null;
}

function expenseResponse(expense) {
  const { description, amountPaise, date, payerId, shares } = expense;
  return {
    id: String(expense._id), description, amountPaise, date, payerId: String(payerId),
    shares: shares.map((share) => ({ memberId: String(share.memberId), amountPaise: share.amountPaise })),
  };
}

function repaymentResponse(repayment) {
  const { fromId, toId, amountPaise, recordedAt } = repayment;
  return { id: String(repayment._id), fromId: String(fromId), toId: String(toId), amountPaise, recordedAt };
}

async function appendRecord(tripId, actorId, collection, requestId, data, check) {
  const fingerprint = createHash('sha256').update(JSON.stringify(data)).digest('hex');
  const record = { ...data, _id: new mongoose.Types.ObjectId(), recordedBy: actorId, recordedAt: new Date(), requestId, fingerprint };

  for (let attempt = 0; attempt < 8; attempt++) {
    const ledger = await Ledger.findById(tripId).lean();
    const current = ledger ?? emptyLedger;
    const existing = current[collection].find((entry) => entry.requestId === requestId && String(entry.recordedBy) === actorId);
    if (existing) {
      return existing.fingerprint === fingerprint ? { status: 200, record: existing }
        : { status: 409, message: 'This save was already used for different details. Start a new save.' };
    }

    const conflict = check(current);
    if (conflict) return conflict;

    // Check and append against the same revision so concurrent saves cannot oversettle a balance.
    if (ledger) {
      const result = await Ledger.updateOne({ _id: tripId, revision: ledger.revision },
        { $push: { [collection]: record }, $inc: { revision: 1 } }, { runValidators: true });
      if (result.modifiedCount === 1) return { status: 201, record };
    } else {
      try {
        await Ledger.create({ _id: tripId, revision: 1, [collection]: [record] });
        return { status: 201, record };
      } catch (error) {
        if (error.code !== 11000) throw error;
      }
    }
  }

  return { status: 503, message: 'Another member is saving changes. Try this save again.' };
}

function prepareSave(req, res, next) {
  const requestId = typeof req.body?.requestId === 'string' ? req.body.requestId.toLowerCase() : '';
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(requestId) || requestId.length !== 36) {
    return res.status(400).json({ message: 'A valid save ID is required.' });
  }
  res.locals.requestId = requestId;
  res.locals.memberIds = new Set(res.locals.trip.members.map(String));
  next();
}

export function createExpenses() {
  const router = Router();

  router.get('/', async (_req, res) => {
    const trip = await res.locals.trip.populate('members', 'name');
    const ledger = await Ledger.findById(trip._id).lean() ?? emptyLedger;
    const spending = getSpending(ledger.expenses);
    res.json({
      trip: { name: trip.name, budgetPaise: trip.budgetPaise, timeZone: trip.timeZone },
      totalPaise: spending.totalPaise,
      members: trip.members.map(({ _id, name }) => ({
        id: String(_id), name, spentPaise: spending.byMember.get(String(_id)) ?? 0,
      })),
      expenses: ledger.expenses.map(expenseResponse).sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id)),
      balances: getBalances(ledger),
      repayments: ledger.repayments.map(repaymentResponse).reverse(),
    });
  });

  router.post('/', prepareSave, async (req, res) => {
    const { trip, auth, requestId, memberIds } = res.locals;
    const description = typeof req.body.description === 'string' ? req.body.description.trim() : '';
    const amountPaise = readAmount(req.body);
    const { date } = req.body;
    const payerId = memberId(req.body.payerId, memberIds);
    const participants = Array.isArray(req.body.participantIds)
      ? req.body.participantIds.map((id) => memberId(id, memberIds)) : [];

    if (!description || description.length > 160 || !amountPaise || !isCalendarDate(date)) {
      return res.status(400).json({ message: 'Enter a description, a positive amount in whole paise, and a valid date.' });
    }
    if (!payerId || !participants.length || participants.includes(null) || new Set(participants).size !== participants.length) {
      return res.status(400).json({ message: 'Choose a trip member as payer and select at least one unique trip member to share the expense.' });
    }

    const data = { description, amountPaise, date, payerId, shares: splitPaise(amountPaise, participants) };
    const result = await appendRecord(trip._id, auth.userId, 'expenses', requestId, data, (ledger) => {
      const existingTotal = ledger.expenses.reduce((sum, expense) => sum + expense.amountPaise, 0);
      if (!Number.isSafeInteger(existingTotal + amountPaise)) {
        return { status: 400, message: 'This amount would make the trip total too large.' };
      }
    });
    res.status(result.status).json(result.record ? expenseResponse(result.record) : { message: result.message });
  });

  router.post('/repayments', prepareSave, async (req, res) => {
    const { trip, auth, requestId, memberIds } = res.locals;
    const amountPaise = readAmount(req.body);
    const fromId = memberId(req.body.fromId, memberIds);
    const toId = memberId(req.body.toId, memberIds);
    if (!amountPaise || !fromId || !toId || fromId === toId) {
      return res.status(400).json({ message: 'Choose two different trip members and a positive amount in whole paise.' });
    }

    const result = await appendRecord(trip._id, auth.userId, 'repayments', requestId, { amountPaise, fromId, toId }, (ledger) => {
      const balance = getBalances(ledger).find((entry) => entry.fromId === fromId && entry.toId === toId);
      if (amountPaise > (balance?.amountPaise ?? 0)) {
        return { status: 409, message: 'This repayment exceeds the current amount owed. Refresh balances and try again.' };
      }
    });
    res.status(result.status).json(result.record ? repaymentResponse(result.record) : { message: result.message });
  });

  return router;
}
