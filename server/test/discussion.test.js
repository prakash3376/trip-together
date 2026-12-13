import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import process from 'node:process';
import { test } from 'node:test';
import mongoose from 'mongoose';

import { createApp } from '../src/app.js';
import { initModels } from '../src/models.js';

test('private discussion supports organizer announcements, independent reads, and safe retries', async (t) => {
  const dbName = `trip_together_discussion_test_${randomBytes(8).toString('hex')}`;
  await mongoose.connect(process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017', { dbName, serverSelectionTimeoutMS: 5000 });
  t.after(async () => {
    try { await mongoose.connection.dropDatabase(); } finally { await mongoose.disconnect(); }
  });
  await initModels();
  const server = createApp(randomBytes(32).toString('hex'), null).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const api = `http://127.0.0.1:${server.address().port}`;

  async function request(path, { token, body, method = body ? 'POST' : 'GET', status = 200 } = {}) {
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    if (body) headers['Content-Type'] = 'application/json';
    const response = await fetch(`${api}${path}`, { method, headers, body: body && JSON.stringify(body) });
    const data = response.status === 204 ? undefined : await response.json();
    assert.ok([status].flat().includes(response.status), `${method} ${path}: ${response.status} ${data?.message ?? ''}`);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    return { status: response.status, data };
  }

  const [organizer, friend, stranger] = await Promise.all(['organizer', 'friend', 'stranger'].map(async (name) => (
    await request('/auth/sign-up', { status: 201, body: { name, email: `${name}@example.test`, password: randomBytes(16).toString('hex') } })
  ).data.token));
  const tripDraft = { name: 'Forum test', destination: 'Goa', startDate: '2028-02-29', endDate: '2028-03-02', budgetPaise: 50000 };
  const { data: trip } = await request('/trips', { token: organizer, body: tripDraft, status: 201 });
  const { data: { inviteCode } } = await request(`/trips/${trip.id}`, { token: organizer });
  await request('/trips/join', { token: friend, body: { inviteCode } });
  const base = `/trips/${trip.id}/discussion`;
  const draft = { kind: 'announcement', text: 'Meet at the station at nine.', requestId: randomUUID() };
  const regular = { kind: 'discussion', text: 'Where should we have lunch?', requestId: randomUUID() };

  await request(base, { status: 401 });
  await request(base, { token: stranger, status: 404 });
  await request(`${base}/unread`, { token: stranger, status: 404 });
  await request(base, { token: stranger, body: regular, status: 404 });
  assert.deepEqual((await request(`${base}/unread`, { token: friend })).data, { count: 0 });
  await request(base, { token: friend, body: draft, status: 403 });
  for (const fields of [{ text: '  ' }, { text: 'x'.repeat(2001) }, { requestId: undefined }, { kind: 'pin' }]) {
    await request(base, { token: organizer, body: { ...draft, ...fields }, status: 400 });
  }

  const creations = await Promise.all([0, 1].map(() => request(base, { token: organizer, body: draft, status: [200, 201] })));
  assert.deepEqual(creations.map((result) => result.status).sort(), [200, 201]);
  const announcement = creations[0].data;
  assert.deepEqual(announcement, creations[1].data);
  assert.equal(announcement.authorName, 'organizer');
  assert.ok(Number.isFinite(Date.parse(announcement.createdAt)));
  await request(base, { token: organizer, body: { ...draft, text: 'Changed on retry.' }, status: 409 });

  const { data: discussion } = await request(base, { token: friend, body: regular, status: 201 });
  const threadPath = `${base}/${announcement.id}`;
  const pinPath = `${threadPath}/pin`;
  const pin = { method: 'PUT', body: { pinned: true } };
  await request(pinPath, { token: friend, ...pin, status: 403 });
  await request(pinPath, { token: stranger, ...pin, status: 404 });
  await request(`${base}/${discussion.id}/pin`, { token: organizer, ...pin, status: 400 });
  await request(pinPath, { token: organizer, ...pin, status: 204 });
  let { data: list } = await request(base, { token: friend });
  assert.equal(list.canAnnounce, false);
  assert.deepEqual(list.threads.map(({ id, pinned, unread }) => ({ id, pinned, unread })), [
    { id: announcement.id, pinned: true, unread: true }, { id: discussion.id, pinned: false, unread: true },
  ]);
  await request(pinPath, { token: organizer, method: 'PUT', body: { pinned: false }, status: 204 });
  list = (await request(base, { token: friend })).data;
  assert.deepEqual(list.threads.map(({ id }) => id), [discussion.id, announcement.id]);
  await request(pinPath, { token: organizer, ...pin, status: 204 });

  await request(threadPath, { token: stranger, status: 404 });
  const { data: privateOther } = await request('/trips', { token: stranger, body: tripDraft, status: 201 });
  await request(`/trips/${privateOther.id}/discussion/${announcement.id}`, { token: stranger, status: 404 });
  const { data: opened } = await request(threadPath, { token: friend });
  assert.equal(opened.canPin, false);
  assert.equal(opened.pinned, true);
  await request(`${threadPath}/read`, { token: stranger, body: { revision: opened.revision }, status: 404 });
  await request(`${threadPath}/read`, { token: friend, body: { revision: opened.revision + 1 }, status: 400 });
  await request(`${threadPath}/read`, { token: friend, body: { revision: opened.revision }, status: 204 });
  assert.deepEqual((await request(`${base}/unread`, { token: friend })).data, { count: 1 });
  assert.deepEqual((await request(`${base}/unread`, { token: organizer })).data, { count: 2 });

  const replyPath = `${threadPath}/replies`;
  const reply = { text: 'I will be there.', requestId: randomUUID() };
  await request(replyPath, { token: stranger, body: reply, status: 404 });
  await request(replyPath, { token: friend, body: { ...reply, text: 'x'.repeat(2001) }, status: 400 });
  const replies = await Promise.all([0, 1].map(() => request(replyPath, { token: friend, body: reply, status: [200, 201] })));
  assert.deepEqual(replies.map((result) => result.status).sort(), [200, 201]);
  assert.deepEqual(replies[0].data, replies[1].data);
  await request(replyPath, { token: friend, body: { ...reply, text: 'Different reply' }, status: 409 });
  await request(`${base}/${replies[0].data.id}/replies`, { token: friend, body: reply, status: 404 });
  const updated = (await request(threadPath, { token: organizer })).data;
  assert.equal(updated.revision, opened.revision + 1);
  assert.deepEqual(updated.replies, [replies[0].data]);
  assert.equal(updated.replies[0].authorName, 'friend');
  assert.ok(Number.isFinite(Date.parse(updated.replies[0].createdAt)));

  await request(`${threadPath}/read`, { token: friend, body: { revision: opened.revision }, status: 204 });
  assert.deepEqual((await request(`${base}/unread`, { token: friend })).data, { count: 2 });
  await Promise.all([updated.revision, opened.revision].map((revision) => request(`${threadPath}/read`, {
    token: friend, body: { revision }, status: 204,
  })));
  list = (await request(base, { token: friend })).data;
  assert.equal(list.threads[0].unread, false);
  assert.equal(list.threads[0].replyCount, 1);
  assert.deepEqual((await request(`${base}/unread`, { token: friend })).data, { count: 1 });
  assert.deepEqual((await request(`${base}/unread`, { token: organizer })).data, { count: 2 });
});
