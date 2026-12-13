import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import process from 'node:process';
import { test } from 'node:test';

import { createSaveRetries } from '../src/api/save-retries.ts';
import { signOutLocally } from '../src/auth/local-sign-out.ts';
import { runSessionRequest } from '../src/auth/session-request.ts';

test('retry uses the same save ID after the network loses a committed response', async (t) => {
  const seen = [];
  const server = createServer(async (request, response) => {
    request.setEncoding('utf8');
    let body = '';
    for await (const chunk of request) body += chunk;
    seen.push(JSON.parse(body));
    if (seen.length === 1) {
      request.socket.destroy();
      return;
    }
    response.writeHead(200, { 'Content-Type': 'application/json' }).end('{"id":"saved-trip"}');
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  process.env.EXPO_PUBLIC_API_URL = `http://127.0.0.1:${server.address().port}`;
  const { apiRequest } = await import('../src/api/client.ts');

  const retries = createSaveRetries(randomUUID);
  const body = { name: 'Trip Together QA' };
  const save = () => retries.send('/trips', body, (payload) => apiRequest('/trips', { method: 'POST', body: payload }, 'test-token'));
  await assert.rejects(save, /Could not reach/);
  assert.deepEqual(await save(), { id: 'saved-trip' });
  assert.deepEqual(seen[0], seen[1]);
  await save();
  assert.notEqual(seen[1].requestId, seen[2].requestId);
});

test('offline sign-out clears the saved token before server revocation and reopening sees no session', async () => {
  let savedToken = 'synthetic-session';
  let revocationAttempted = false;
  await signOutLocally(async () => { savedToken = null; }, async () => {
    assert.equal(savedToken, null);
    revocationAttempted = true;
    throw new Error('network unavailable');
  });
  const reopen = () => Promise.resolve(savedToken);
  assert.equal(await reopen(), null);
  assert.ok(revocationAttempted);

  let calledAfterStorageFailure = false;
  await assert.rejects(signOutLocally(async () => { throw new Error('storage unavailable'); }, async () => {
    calledAfterStorageFailure = true;
  }), /storage unavailable/);
  assert.equal(calledAfterStorageFailure, false);
});

test('switching accounts discards late responses and authorization errors from the old session', async () => {
  let sessionId = 1;
  const isAccountA = () => sessionId === 1;
  let resolveOldTrips;
  let rejectOldRequest;
  let oldErrorsHandled = 0;
  const handleOldError = async () => { oldErrorsHandled += 1; };
  const oldTrips = runSessionRequest(isAccountA, () => new Promise((resolve) => {
    resolveOldTrips = resolve;
  }), handleOldError);
  const oldRequest = runSessionRequest(isAccountA, () => new Promise((_resolve, reject) => {
    rejectOldRequest = reject;
  }), handleOldError);

  await signOutLocally(async () => { sessionId = null; });
  sessionId = 2;
  const isAccountB = () => sessionId === 2;
  const networkError = new Error('API unreachable');
  const loadTrips = (send) => runSessionRequest(isAccountB, send, async () => {});
  await assert.rejects(loadTrips(async () => { throw networkError; }), networkError);
  assert.deepEqual(await loadTrips(async () => []), []);

  resolveOldTrips([{ id: 'private-trip' }]);
  rejectOldRequest(Object.assign(new Error('Expired token'), { status: 401 }));
  await Promise.all([
    assert.rejects(oldTrips, /Please sign in/),
    assert.rejects(oldRequest, /Please sign in/),
    assert.rejects(runSessionRequest(isAccountA, async () => assert.fail('Old callback sent a request'), handleOldError),
      /Please sign in/),
  ]);
  assert.equal(oldErrorsHandled, 0);
  assert.equal(sessionId, 2);
});
