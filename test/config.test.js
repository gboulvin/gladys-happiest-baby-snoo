import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CONFIG, normalizeConfig } from '../src/config.js';

test('an empty config falls back on the defaults', () => {
  assert.deepEqual(normalizeConfig(), DEFAULT_CONFIG);
});

test('the credentials are trimmed and the white noise duration is clamped to steps of 5', () => {
  const config = normalizeConfig({ email: '  a@b.test ', white_noise_timeout: '47' });
  assert.equal(config.email, 'a@b.test');
  assert.equal(config.white_noise_timeout, 45);
  assert.equal(normalizeConfig({ white_noise_timeout: 1000 }).white_noise_timeout, 180);
  assert.equal(normalizeConfig({ white_noise_timeout: 'abc' }).white_noise_timeout, 15);
});
