import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import process from 'node:process';
import { test } from 'node:test';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';

import { createApp } from '../src/app.js';
import { initModels, Trip, User } from '../src/models.js';

test('trip membership protects itinerary, expenses, and balances', async (t) => {
  const secret = randomBytes(32).toString('hex');
  const dbName = `trip_together_test_${randomBytes(8).toString('hex')}`;
  await mongoose.connect(process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017', {
    dbName, serverSelectionTimeoutMS: 5000,
  });
  t.after(async () => {
    try {
      await mongoose.connection.dropDatabase();
    } finally {
      await mongoose.disconnect();
    }
  });
  await initModels();

  const server = createApp(secret).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  async function request(path, { token, body, method = body ? 'POST' : 'GET', status = 200 } = {}) {
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (body) headers['Content-Type'] = 'application/json';
    const response = await fetch(`${baseUrl}${path}`, { method, headers, body: body && JSON.stringify(body) });
    const data = response.status === 204 ? undefined : await response.json();
    const expected = Array.isArray(status) ? status : [status];
    assert.ok(expected.includes(response.status), `${method} ${path} returned ${response.status}, expected ${expected.join(' or ')}`);
    return data;
  }

  const first = { name: 'Asha', email: 'asha@example.test', password: randomBytes(16).toString('hex') };
  const second = { name: 'Dev', email: 'dev@example.test', password: randomBytes(16).toString('hex') };
  const registration = await request('/auth/sign-up', { body: first, status: 201 });
  await request('/auth/sign-up', { body: second, status: 201 });
  await request('/auth/sign-up', { body: { ...first, email: first.email.toUpperCase() }, status: 409 });

  const storedUser = await User.findOne({ email: first.email }).select('+passwordHash');
  assert.notEqual(storedUser.passwordHash, first.password);
  assert.ok(await bcrypt.compare(first.password, storedUser.passwordHash));
  assert.deepEqual(Object.keys(registration.user).sort(), ['email', 'id', 'name']);
  await request('/auth/sign-in', { body: { ...first, password: 'wrong-password' }, status: 401 });
  const owner = await request('/auth/sign-in', { body: { ...first, email: first.email.toUpperCase() } });
  const guest = await request('/auth/sign-in', { body: second });
  assert.deepEqual(await request('/auth/me', { token: owner.token }), owner.user);

  const { exp, sub, jti, iss } = jwt.decode(owner.token);
  assert.ok(exp > Date.now() / 1000);
  const expired = jwt.sign({ sub, jti, iss, exp: Math.floor(Date.now() / 1000) - 1 }, secret);
  await request('/trips', { token: expired, status: 401 });
  await request('/trips', { status: 401 });
  await request('/trips/join', { body: { inviteCode: 'BAD' }, status: 401 });

  const draft = { name: 'Goa weekend', destination: 'Goa', startDate: '2028-02-29', endDate: '2028-03-02', budgetPaise: 500050 };
  await request('/trips', { body: draft, status: 401 });
  for (const invalidDraft of [{ startDate: '2028-02-30' }, { endDate: '2028-02-28' }, { budgetPaise: 5.5 }]) {
    await request('/trips', { token: owner.token, body: { ...draft, ...invalidDraft }, status: 400 });
  }
  const trip = await request('/trips', { token: owner.token, body: { ...draft, members: [guest.user.id] }, status: 201 });
  const details = await request(`/trips/${trip.id}`, { token: owner.token });
  assert.equal(details.budgetPaise, 500050);
  assert.deepEqual(details.members, [{ id: owner.user.id, name: first.name }]);
  assert.equal(details.creatorId, owner.user.id);
  assert.match(details.inviteCode, /^[A-F0-9]{16}$/);
  assert.deepEqual(await request('/trips', { token: owner.token }), [trip]);
  assert.deepEqual(await request('/trips', { token: guest.token }), []);
  await request(`/trips/${trip.id}`, { token: guest.token, status: 404 });
  await request(`/trips/${trip.id}`, { status: 401 });

  await request('/trips/join', { token: guest.token, body: { inviteCode: 'BAD' }, status: 400 });
  const unknownCode = details.inviteCode.replace(/^./, (char) => char === 'A' ? 'B' : 'A');
  await request('/trips/join', { token: guest.token, body: { inviteCode: unknownCode }, status: 404 });
  const join = { token: guest.token, body: { inviteCode: ` ${details.inviteCode.toLowerCase()} ` } };
  assert.deepEqual(await Promise.all([request('/trips/join', join), request('/trips/join', join)]), [trip, trip]);
  await request('/trips/join', join);
  await request('/trips/join', { ...join, token: owner.token });
  assert.deepEqual(await request('/trips', { token: guest.token }), [trip]);
  const joined = await request(`/trips/${trip.id}`, { token: guest.token });
  assert.deepEqual(joined.members, [{ id: owner.user.id, name: first.name }, { id: guest.user.id, name: second.name }]);
  assert.deepEqual((await Trip.findById(trip.id)).members.map(String), [owner.user.id, guest.user.id]);

  const itineraryPath = `/trips/${trip.id}/itinerary`;
  // Existing trips can lack a stored time zone.
  await Trip.collection.updateOne({ _id: new mongoose.Types.ObjectId(trip.id) }, { $unset: { timeZone: '' } });
  const emptyItinerary = await request(itineraryPath, { token: owner.token });
  assert.equal(emptyItinerary.trip.timeZone, 'Asia/Kolkata');
  assert.deepEqual(emptyItinerary.activities, []);

  const outsider = await request('/auth/sign-up', {
    body: { name: 'Other traveller', email: 'other@example.test', password: randomBytes(16).toString('hex') },
    status: 201,
  });
  const activityDraft = { title: 'Visit the fort', date: '2028-02-29', time: '15:00', location: 'Aguada Fort' };
  await request(itineraryPath, { status: 401 });
  await request(itineraryPath, { token: outsider.token, status: 404 });
  await request(itineraryPath, { token: outsider.token, body: activityDraft, status: 404 });
  for (const fields of [
    { date: '2028-02-28' }, { date: '2028-03-03' }, { date: '2028-02-30' },
    { time: '24:00' }, { time: '09:00\n' }, { title: '  ' }, { location: '' }, { notes: false },
  ]) {
    await request(itineraryPath, { token: owner.token, body: { ...activityDraft, ...fields }, status: 400 });
  }

  const later = await request(itineraryPath, { token: guest.token, body: activityDraft, status: 201 });
  const finalDay = await request(itineraryPath, {
    token: owner.token, body: { ...activityDraft, date: '2028-03-02', time: '08:00' }, status: 201,
  });
  const earlier = await request(itineraryPath, {
    token: owner.token, body: { ...activityDraft, time: '09:30', title: 'Breakfast', notes: 'Meet at the entrance' }, status: 201,
  });
  assert.equal(later.notes, '');
  assert.deepEqual((await request(itineraryPath, { token: guest.token })).activities, [earlier, later, finalDay]);

  const activityPath = `${itineraryPath}/${later.id}`;
  const movedDraft = { ...later, date: '2028-03-01', time: '10:30', location: 'Fort Aguada Lighthouse' };
  await request(activityPath, { method: 'PUT', body: movedDraft, status: 401 });
  await request(activityPath, { token: outsider.token, method: 'PUT', body: movedDraft, status: 404 });
  await request(activityPath, { token: outsider.token, method: 'DELETE', body: { version: later.version }, status: 404 });
  await request(activityPath, { token: owner.token, method: 'PUT', body: { ...movedDraft, date: '2028-03-03' }, status: 400 });
  const otherTrip = await request('/trips', { token: outsider.token, body: draft, status: 201 });
  const wrongTripPath = `/trips/${otherTrip.id}/itinerary/${later.id}`;
  await request(wrongTripPath, { token: outsider.token, method: 'PUT', body: movedDraft, status: 404 });
  await request(wrongTripPath, { token: outsider.token, method: 'DELETE', body: { version: later.version }, status: 404 });

  const moved = await request(activityPath, { token: owner.token, method: 'PUT', body: movedDraft });
  assert.equal(moved.version, later.version + 1);
  assert.equal(moved.location, movedDraft.location);
  await request(activityPath, { token: guest.token, method: 'PUT', body: movedDraft, status: 409 });
  await request(activityPath, { token: guest.token, method: 'DELETE', body: { version: later.version }, status: 409 });
  assert.deepEqual((await request(itineraryPath, { token: guest.token })).activities, [earlier, moved, finalDay]);
  await request(activityPath, { token: guest.token, method: 'DELETE', body: { version: moved.version }, status: 204 });
  assert.deepEqual((await request(itineraryPath, { token: owner.token })).activities, [earlier, finalDay]);

  async function expenseTrip(accounts = [guest, outsider]) {
    const trip = await request('/trips', { token: owner.token, body: draft, status: 201 });
    const { inviteCode } = await request(`/trips/${trip.id}`, { token: owner.token });
    for (const account of accounts) await request('/trips/join', { token: account.token, body: { inviteCode } });
    return `/trips/${trip.id}/expenses`;
  }

  const threeIds = [owner.user.id, guest.user.id, outsider.user.id];
  const expenseBody = (amountPaise, participantIds = threeIds) => ({
    requestId: randomUUID(), description: 'Trip meal', amountPaise, date: draft.startDate, payerId: owner.user.id, participantIds,
  });

  await t.test('₹900 shared by three including the payer assigns ₹300 each', async () => {
    const path = await expenseTrip();
    const expense = await request(path, { token: owner.token, body: expenseBody(90000), status: 201 });
    assert.deepEqual(expense.shares.map((share) => share.amountPaise), [30000, 30000, 30000]);
    const ledger = await request(path, { token: guest.token });
    assert.equal(ledger.totalPaise, 90000);
    assert.equal(ledger.trip.budgetPaise, 500050);
    assert.deepEqual(ledger.members.map((member) => member.spentPaise), [30000, 30000, 30000]);
    assert.deepEqual(ledger.balances, [guest, outsider].sort((a, b) => a.user.id.localeCompare(b.user.id)).map((account) => ({
      fromId: account.user.id, toId: owner.user.id, amountPaise: 30000,
    })));
  });

  await t.test('₹100 split three ways yields ₹33.34, ₹33.33, ₹33.33 and saves once on retry', async () => {
    const path = await expenseTrip();
    const body = expenseBody(10000);
    const [firstSave, concurrentRetry] = await Promise.all([
      request(path, { token: owner.token, body, status: [200, 201] }),
      request(path, { token: owner.token, body, status: [200, 201] }),
    ]);
    assert.deepEqual(firstSave, concurrentRetry);
    assert.deepEqual(firstSave.shares.map((share) => share.memberId), [...threeIds].sort());
    assert.deepEqual(firstSave.shares.map((share) => share.amountPaise), [3334, 3333, 3333]);
    assert.equal(firstSave.shares.reduce((sum, share) => sum + share.amountPaise, 0), 10000);
    const reordered = await request(path, { token: owner.token, body: { ...body, participantIds: [...threeIds].reverse() } });
    assert.equal(reordered.id, firstSave.id);
    await request(path, { token: owner.token, body: { ...body, amountPaise: 10001 }, status: 409 });
    assert.deepEqual((await request(path, { token: owner.token })).expenses, [firstSave]);
  });

  await t.test('a member can pay without sharing the expense, and outsiders are rejected', async () => {
    const path = await expenseTrip([guest]);
    const body = expenseBody(12000, [guest.user.id]);
    await request(path, { status: 401 });
    await request(path, { token: outsider.token, status: 404 });
    await request(path, { token: outsider.token, body, status: 404 });
    await request(path, { token: owner.token, body: { ...body, payerId: outsider.user.id }, status: 400 });
    await request(path, { token: owner.token, body: { ...body, participantIds: threeIds }, status: 400 });
    await request(path, { token: owner.token, body: { ...body, participantIds: [guest.user.id, guest.user.id] }, status: 400 });
    await request(path, { token: owner.token, body: { ...body, amountPaise: 120.5 }, status: 400 });
    await request(path, { token: guest.token, body, status: 201 });
    const ledger = await request(path, { token: owner.token });
    assert.deepEqual(ledger.members.map((member) => member.spentPaise), [0, 12000]);
    assert.deepEqual(ledger.balances, [{ fromId: guest.user.id, toId: owner.user.id, amountPaise: 12000 }]);
  });

  await t.test('a ₹100 partial repayment reduces ₹300 owed to ₹200 while spending stays ₹900', async () => {
    const path = await expenseTrip();
    await request(path, { token: owner.token, body: expenseBody(90000), status: 201 });
    const before = await request(path, { token: guest.token });
    const body = { requestId: randomUUID(), fromId: guest.user.id, toId: owner.user.id, amountPaise: 10000 };
    const repaymentPath = `${path}/repayments`;
    await request(repaymentPath, { body, status: 401 });
    await request(repaymentPath, { token: guest.token, body: { ...body, fromId: owner.user.id, toId: guest.user.id }, status: 409 });
    const partial = await request(repaymentPath, { token: guest.token, body, status: 201 });
    assert.deepEqual(await request(repaymentPath, { token: guest.token, body }), partial);
    await request(repaymentPath, { token: guest.token, body: { ...body, requestId: randomUUID(), amountPaise: 20001 }, status: 409 });
    const after = await request(path, { token: owner.token });
    assert.equal(after.totalPaise, 90000);
    assert.equal(after.totalPaise, before.totalPaise);
    assert.deepEqual(after.expenses, before.expenses);
    assert.deepEqual(after.members, before.members);
    assert.deepEqual(after.repayments, [partial]);
    assert.equal(after.balances.find((debt) => debt.fromId === guest.user.id).amountPaise, 20000);

    const concurrent = await Promise.all([0, 1].map(() => request(repaymentPath, {
      token: guest.token, body: { ...body, requestId: randomUUID(), amountPaise: 15000 }, status: [201, 409],
    })));
    assert.equal(concurrent.filter((row) => row.id).length, 1);
    assert.equal(concurrent.filter((row) => row.message).length, 1);
    const finalPayment = { ...body, requestId: randomUUID(), amountPaise: 5000 };
    const full = await request(repaymentPath, { token: guest.token, body: finalPayment, status: 201 });
    assert.deepEqual(await request(repaymentPath, { token: guest.token, body: finalPayment }), full);
    const settled = await request(path, { token: guest.token });
    assert.equal(settled.balances.find((debt) => debt.fromId === guest.user.id), undefined);
    assert.equal(settled.repayments.length, 3);
    assert.equal(settled.totalPaise, 90000);
  });

  const tripsBeforeSignOut = await request('/trips', { token: guest.token });
  assert.ok(tripsBeforeSignOut.some((saved) => saved.id === trip.id));
  await request('/auth/sign-out', { token: guest.token, method: 'POST', status: 204 });
  await request('/trips', { token: guest.token, status: 401 });
  const signedInAgain = await request('/auth/sign-in', { body: second });
  assert.deepEqual(await request('/trips', { token: signedInAgain.token }), tripsBeforeSignOut);
});
