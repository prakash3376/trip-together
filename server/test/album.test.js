import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { createHmac, randomBytes, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import process from 'node:process';
import { test } from 'node:test';
import mongoose from 'mongoose';
import sharp from 'sharp';

import { todaySchedule } from '../../src/trips/itinerary.ts';
import { createApp } from '../src/app.js';
import { initModels, Photo } from '../src/models.js';
import { createPhotoStorage } from '../src/photo-storage.js';

test('Cloudinary SDK generates an expiring authenticated download URL', () => {
  const secret = 'test-only-not-a-real-cloudinary-secret';
  const storage = createPhotoStorage({ CLOUDINARY_CLOUD_NAME: 'example', CLOUDINARY_API_KEY: '123456', CLOUDINARY_API_SECRET: secret });
  const expiresAt = Math.floor(Date.now() / 1000) + 300;
  const url = new URL(storage.sign('trip-together/test-photo', expiresAt));
  assert.equal(url.origin, 'https://api.cloudinary.com');
  assert.equal(url.pathname, '/v1_1/example/image/download');
  assert.equal(url.searchParams.get('type'), 'authenticated');
  assert.equal(url.searchParams.get('public_id'), 'trip-together/test-photo');
  assert.equal(url.searchParams.get('format'), 'jpg');
  assert.equal(url.searchParams.get('expires_at'), String(expiresAt));
  assert.match(url.searchParams.get('signature'), /^[0-9a-f]{40,64}$/);
  assert.ok(!url.href.includes(secret));
  assert.equal(createPhotoStorage({}), null);
});

test('photo storage rejects a cloud name copied with an extra environment assignment', (t) => {
  const warning = t.mock.method(console, 'warn', () => {});
  assert.equal(createPhotoStorage({
    CLOUDINARY_CLOUD_NAME: 'CLOUDINARY_CLOUD_NAME=example',
    CLOUDINARY_API_KEY: '123456',
    CLOUDINARY_API_SECRET: 'test-only-secret',
  }), null);
  assert.deepEqual(warning.mock.calls.map((call) => call.arguments), [
    ['Invalid album storage configuration: CLOUDINARY_CLOUD_NAME must contain only the cloud name.'],
  ]);
});

test('organizer, friend, and unrelated account exercise the shared trip and a solo trip', async (t) => {
  const dbName = `trip_together_album_test_${randomBytes(8).toString('hex')}`;
  await mongoose.connect(process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017', { dbName, serverSelectionTimeoutMS: 5000 });
  t.after(async () => {
    try { await mongoose.connection.dropDatabase(); } finally { await mongoose.disconnect(); }
  });
  await initModels();

  const objects = new Map();
  const signingKey = randomBytes(32);
  function signDownload(path, expiry) {
    return createHmac('sha256', signingKey).update(`${path}:${expiry}`).digest('hex');
  }
  const mock = createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const expiry = Number(url.searchParams.get('expires_at'));
    if (expiry <= Date.now() / 1000 || signDownload(url.pathname, expiry) !== url.searchParams.get('signature')) {
      res.writeHead(401).end();
      return;
    }
    const bytes = objects.get(decodeURIComponent(url.pathname.slice(1)));
    if (!bytes) { res.writeHead(404).end(); return; }
    res.writeHead(200, { 'Content-Type': 'image/jpeg' }).end(bytes);
  }).listen(0, '127.0.0.1');
  await once(mock, 'listening');
  t.after(() => new Promise((resolve) => mock.close(resolve)));
  const origin = `http://127.0.0.1:${mock.address().port}`;

  let failingStep;
  const warning = t.mock.method(console, 'warn', () => {});
  let signatures = 0;
  const storage = {
    async upload(id, bytes) {
      if (failingStep === (id.endsWith('-thumbnail') ? 'thumbnail' : 'original')) {
        throw Object.assign(new Error('cloud_name mismatch. https://example.test/private?signature=test-only-secret'), { http_code: 401 });
      }
      objects.set(id, bytes);
    },
    async remove(id) { objects.delete(id); },
    sign(id, expiry) {
      signatures++;
      const path = `/${encodeURIComponent(id)}`;
      return `${origin}${path}?expires_at=${expiry}&signature=${signDownload(path, expiry)}`;
    },
  };
  const server = createApp(randomBytes(32).toString('hex'), storage).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const api = `http://127.0.0.1:${server.address().port}`;

  async function request(path, { token, body, status = 200, method = body ? 'POST' : 'GET' } = {}) {
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;
    const multipart = body instanceof FormData;
    if (body && !multipart) headers['Content-Type'] = 'application/json';
    const response = await fetch(`${api}${path}`, {
      method, headers, body: multipart ? body : JSON.stringify(body),
    });
    const data = response.status === 204 ? undefined : await response.json();
    assert.ok([status].flat().includes(response.status), `${method} ${path}: ${response.status} ${data?.message ?? ''}`);
    assert.equal(response.headers.get('cache-control'), 'no-store');
    return data;
  }

  const [owner, member, stranger] = await Promise.all(['owner', 'member', 'stranger'].map((name) => request('/auth/sign-up', {
    body: { name, email: `${name}@example.test`, password: randomBytes(16).toString('hex') }, status: 201,
  })));
  const draft = { requestId: randomUUID(), name: 'Goa', destination: 'Goa', startDate: '2028-02-29', endDate: '2028-03-02', budgetPaise: 50000 };
  const [trip, retriedTrip] = await Promise.all([0, 1].map(() => request('/trips', { token: owner.token, body: draft, status: [200, 201] })));
  assert.deepEqual(trip, retriedTrip);
  assert.deepEqual(await request('/trips', { token: owner.token }), [trip]);
  await request('/trips', { token: owner.token, body: { ...draft, name: 'Different trip' }, status: 409 });
  await request('/trips', { token: owner.token, body: { ...draft, requestId: 'invalid' }, status: 400 });
  const { inviteCode } = await request(`/trips/${trip.id}`, { token: owner.token });
  await request('/trips/join', { token: member.token, body: { inviteCode } });
  const otherTrip = await request('/trips', { token: stranger.token, body: draft, status: 201 });
  assert.notEqual(otherTrip.id, trip.id);
  assert.deepEqual(await request('/trips', { token: member.token }), [trip]);
  assert.deepEqual(await request('/trips', { token: stranger.token }), [otherTrip]);

  const itinerary = `/trips/${trip.id}/itinerary`;
  const activityDraft = { requestId: randomUUID(), title: 'Beach walk', date: draft.startDate, time: '12:00', location: 'Miramar Beach' };
  const [walk, retriedWalk] = await Promise.all([0, 1].map(() => request(itinerary, {
    token: owner.token, body: activityDraft, status: [200, 201],
  })));
  assert.deepEqual(walk, retriedWalk);
  await request(itinerary, { token: owner.token, body: { ...activityDraft, title: 'Changed retry' }, status: 409 });
  assert.deepEqual((await request(itinerary, { token: member.token })).activities, [walk]);
  await request(itinerary, { token: stranger.token, status: 404 });
  await request(`${itinerary}/${walk.id}`, { token: stranger.token, method: 'PUT', body: walk, status: 404 });
  const movedWalk = await request(`${itinerary}/${walk.id}`, {
    token: member.token, method: 'PUT', body: { ...walk, time: '11:30' },
  });
  const asOf = new Date('2028-02-29T06:00:00Z');
  assert.deepEqual(todaySchedule(await request(itinerary, { token: owner.token }), asOf), {
    status: 'during', date: draft.startDate, entries: [movedWalk], nextId: movedWalk.id,
  });
  await request(`${itinerary}/${walk.id}`, { token: member.token, method: 'DELETE', body: { version: movedWalk.version }, status: 204 });
  await request(`${itinerary}/${walk.id}`, { token: member.token, method: 'DELETE', body: { version: movedWalk.version }, status: 204 });
  await request(itinerary, { token: owner.token, body: activityDraft, status: 410 });
  assert.deepEqual((await request(itinerary, { token: owner.token })).activities, []);

  const expenses = `/trips/${trip.id}/expenses`;
  const expenseDraft = {
    requestId: randomUUID(), description: 'Lunch', amountPaise: 10000, date: draft.startDate,
    payerId: owner.user.id, participantIds: [owner.user.id, member.user.id],
  };
  const expense = await request(expenses, { token: member.token, body: expenseDraft, status: 201 });
  assert.deepEqual(expense.shares.map((share) => share.amountPaise), [5000, 5000]);
  const repayment = { requestId: randomUUID(), amountPaise: 1250, fromId: member.user.id, toId: owner.user.id };
  await request(`${expenses}/repayments`, { token: stranger.token, body: repayment, status: 404 });
  await request(`${expenses}/repayments`, { token: member.token, body: repayment, status: 201 });
  const ledger = await request(expenses, { token: owner.token });
  assert.equal(ledger.totalPaise, 10000);
  assert.deepEqual(ledger.members.map((entry) => entry.spentPaise), [5000, 5000]);
  assert.deepEqual(ledger.balances, [{ fromId: member.user.id, toId: owner.user.id, amountPaise: 3750 }]);
  const album = `/trips/${trip.id}/album`;

  const png = await sharp({ create: { width: 800, height: 500, channels: 3, background: '#235536' } }).png().toBuffer();
  const uploadId = randomUUID();
  function form(bytes = png, day = '2028-02-29', id = uploadId) {
    const data = new FormData();
    data.append('day', day);
    data.append('uploadId', id);
    data.append('photo', new Blob([bytes], { type: 'image/png' }), 'image.png');
    return data;
  }

  await request(album, { status: 401 });
  await request(album, { token: stranger.token, status: 404 });
  await request(album, { token: stranger.token, body: form(), status: 404 });
  await request(album, { token: member.token, body: form(png, '2028-03-03'), status: 400 });
  await request(album, { token: member.token, body: form(Buffer.from('fake PNG')), status: 415 });
  await request(album, { token: member.token, body: form(png.subarray(0, 40)), status: 415 });
  await request(album, { token: member.token, body: form(Buffer.alloc(10 * 1024 * 1024 + 1)), status: 413 });
  assert.equal(objects.size, 0);

  for (const step of ['original', 'thumbnail']) {
    failingStep = step;
    await request(album, { token: member.token, body: form(), status: 502 });
    assert.equal(objects.size, 0);
  }
  assert.deepEqual(warning.mock.calls.map((call) => call.arguments), ['original', 'thumbnail'].map((step) => [
    'Album storage failure', { operation: 'upload', step, providerStatus: 401, reason: 'cloud-name' },
  ]));
  assert.deepEqual((await request(album, { token: owner.token })).photos, []);
  assert.equal(objects.size, 0);
  assert.equal(await Photo.countDocuments(), 0);
  failingStep = undefined;

  const [uploaded, retriedUpload] = await Promise.all([0, 1].map(() => request(album, {
    token: member.token, body: form(), status: [200, 201],
  })));
  assert.deepEqual(uploaded, retriedUpload);
  assert.deepEqual(await request(album, { token: member.token, body: form() }), uploaded);
  await request(album, { token: member.token, body: form(png, '2028-03-02'), status: 409 });
  const stored = await Photo.findById(uploaded.id).lean();
  assert.equal(String(stored.trip), trip.id);
  assert.equal(String(stored.uploader), member.user.id);
  assert.equal(stored.day, '2028-02-29');
  assert.notEqual(stored.storageId, stored.thumbnailId);
  assert.equal(objects.size, 2);
  assert.equal(await Photo.countDocuments(), 1);

  const fullPath = `${album}/${uploaded.id}`;
  await request(fullPath, { status: 401 });
  await request(fullPath, { token: stranger.token, status: 404 });
  await request(`/trips/${otherTrip.id}/album/${uploaded.id}`, { token: stranger.token, status: 404 });
  assert.equal(signatures, 0);

  const gallery = await request(album, { token: owner.token });
  const full = await request(fullPath, { token: owner.token });
  assert.equal(full.uploaderId, member.user.id);
  assert.equal(gallery.photos.length, 1);
  for (const [photoUrl, expectedWidth] of [[full.url, 800], [gallery.photos[0].thumbnailUrl, 400]]) {
    const url = new URL(photoUrl);
    const expiresAt = Number(url.searchParams.get('expires_at'));
    assert.ok(expiresAt > Date.now() / 1000 && expiresAt <= Date.now() / 1000 + 300);
    const response = await fetch(url);
    assert.equal(response.status, 200);
    const image = await sharp(Buffer.from(await response.arrayBuffer())).metadata();
    assert.equal(image.format, 'jpeg');
    assert.equal(image.width, expectedWidth);
    assert.equal((await fetch(`${url.origin}${url.pathname}`)).status, 401);
  }
  const expired = storage.sign(stored.storageId, Math.floor(Date.now() / 1000) - 1);
  assert.equal((await fetch(expired)).status, 401);

  const soloPath = `/trips/${otherTrip.id}`;
  const solo = await request(soloPath, { token: stranger.token });
  assert.deepEqual(solo.members.map(({ id }) => id), [stranger.user.id]);
  const soloActivity = await request(`${soloPath}/itinerary`, { token: stranger.token, body: activityDraft, status: 201 });
  assert.equal(todaySchedule(await request(`${soloPath}/itinerary`, { token: stranger.token }), asOf).nextId, soloActivity.id);
  await request(`${soloPath}/expenses`, { token: stranger.token, status: 201, body: {
    ...expenseDraft, payerId: stranger.user.id, participantIds: [stranger.user.id],
  } });
  const soloLedger = await request(`${soloPath}/expenses`, { token: stranger.token });
  assert.equal(soloLedger.totalPaise, 10000);
  assert.equal(soloLedger.members[0].spentPaise, 10000);
  assert.deepEqual(soloLedger.balances, []);
  const soloPhoto = await request(`${soloPath}/album`, { token: stranger.token, body: form(), status: 201 });
  const soloAccess = await request(`${soloPath}/album/${soloPhoto.id}`, { token: stranger.token });
  await request(`${soloPath}/album/${soloPhoto.id}`, { token: owner.token, status: 404 });
  assert.equal((await fetch(soloAccess.url)).status, 200);

  assert.deepEqual(await request('/auth/me', { token: member.token }), member.user);
  await request('/auth/sign-out', { token: member.token, method: 'POST', status: 204 });
  await request('/auth/me', { token: member.token, status: 401 });
  await request(fullPath, { token: member.token, status: 401 });
});
