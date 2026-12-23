import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SnooAuthError, SnooCloud } from '../src/snoo/cloud.js';

const json = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });

const AUTH = { AuthenticationResult: { IdToken: 'id1', RefreshToken: 'ref1', ExpiresIn: 3600 } };

function cloudWith(handler) {
  const calls = [];
  const fetchImpl = async (url, options = {}) => {
    calls.push({ url, options, body: options.body ? JSON.parse(options.body) : undefined });
    return handler(url, options, calls);
  };
  return { cloud: new SnooCloud({ email: 'a@b.test', password: 'pw', fetchImpl }), calls };
}

test('login then device list uses the id token as a bearer', async () => {
  const { cloud, calls } = cloudWith((url) =>
    url.includes('cognito')
      ? json(AUTH)
      : json({
          snoo: [
            {
              serialNumber: 'S1',
              name: 'Snoo',
              awsIoT: { thingName: 'thing', clientEndpoint: 'iot.test' },
            },
          ],
        }),
  );
  const devices = await cloud.getDevices();
  assert.deepEqual(calls[0].body.AuthParameters, { USERNAME: 'a@b.test', PASSWORD: 'pw' });
  assert.equal(calls[0].body.AuthFlow, 'USER_PASSWORD_AUTH');
  assert.equal(calls[1].options.headers.authorization, 'Bearer id1');
  assert.deepEqual(
    devices.map((d) => [d.serialNumber, d.thingName, d.endpoint]),
    [['S1', 'thing', 'iot.test']],
  );
  // A silent server must not block the integration: every request has a deadline.
  for (const { options } of calls) assert.ok(options.signal instanceof AbortSignal);
});

test('a wrong password is a SnooAuthError', async () => {
  const { cloud } = cloudWith(() => json({ __type: 'NotAuthorizedException' }, 400));
  await assert.rejects(cloud.getDevices(), SnooAuthError);
});

test('a sign-in answer cut by the deadline is a timeout, not a refusal', async () => {
  const timeout = new DOMException('The operation was aborted due to timeout', 'TimeoutError');
  const { cloud } = cloudWith(() => ({
    ok: true,
    status: 200,
    json: async () => {
      throw timeout;
    },
  }));
  await assert.rejects(cloud.login(), (err) => err === timeout);
});

test('the token is refreshed before it expires, keeping the refresh token', async () => {
  const { cloud, calls } = cloudWith(() =>
    json({ AuthenticationResult: { IdToken: 'id2', ExpiresIn: 3600 } }),
  );
  cloud.tokens = { idToken: 'old', refreshToken: 'ref1', expiresAt: Date.now() + 1000 };
  assert.equal(await cloud.idToken(), 'id2');
  assert.equal(calls[0].body.AuthFlow, 'REFRESH_TOKEN_AUTH');
  assert.equal(cloud.tokens.refreshToken, 'ref1');
  await cloud.idToken();
  assert.equal(calls.length, 1, 'a fresh token is reused');
});

test('commands need a live session and carry the thing topic', () => {
  const { cloud } = cloudWith(() => json(AUTH));
  assert.throws(() => cloud.publishCommand('S1', 'send_status'), /not connected/);
  const published = [];
  cloud.sessions.set('S1', {
    device: { thingName: 'thing' },
    session: { publish: (topic, payload) => published.push([topic, JSON.parse(payload)]) },
  });
  cloud.publishCommand('S1', 'go_to_state', { state: 'LEVEL1', hold: 'off' });
  assert.equal(published[0][0], 'thing/state_machine/control');
  assert.equal(published[0][1].command, 'go_to_state');
  assert.equal(published[0][1].state, 'LEVEL1');
  assert.ok(published[0][1].ts > 0);
});
