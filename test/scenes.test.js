import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { SCENE_ACTIONS } from '../src/scenes.js';
import { deviceExternalId } from '../src/devices/bassinet.js';
import { SNOO, startedService } from './helpers.js';

const manifest = JSON.parse(
  await readFile(new URL('../gladys-assistant-integration.json', import.meta.url), 'utf8'),
);
const declaration = (key) => manifest.scene_actions.find((action) => action.key === key);

test('set_level sends the level and returns the declared outputs', async () => {
  const { service, gladys, cloud } = await startedService();
  const device = deviceExternalId(gladys, SNOO.serialNumber);
  const outputs = await SCENE_ACTIONS.set_level(service, { fields: { device, level: 'level3' } });
  assert.deepEqual(outputs, { sent: true });
  assert.deepEqual(cloud.commands[0].params, { state: 'LEVEL3', hold: 'off' });
  await SCENE_ACTIONS.set_level(service, { fields: { device, level: 'stop' } });
  assert.equal(cloud.commands[1].params.state, 'ONLINE');
  for (const key of Object.keys(outputs)) {
    assert.ok(declaration('set_level').outputs.some((o) => o.key === key));
  }
});

test('every set_level option is understood', async () => {
  const { service, gladys, cloud } = await startedService();
  const device = deviceExternalId(gladys, SNOO.serialNumber);
  const options = declaration('set_level').fields.find((f) => f.key === 'level').options;
  for (const { value } of options) {
    await SCENE_ACTIONS.set_level(service, { fields: { device, level: value } });
  }
  assert.equal(cloud.commands.length, options.length);
});

test('set_white_noise uses the given or the configured duration', async () => {
  const { service, gladys, cloud } = await startedService({ white_noise_timeout: 30 });
  const device = deviceExternalId(gladys, SNOO.serialNumber);
  await SCENE_ACTIONS.set_white_noise(service, { fields: { device, state: 'on' } });
  await SCENE_ACTIONS.set_white_noise(service, { fields: { device, state: 'on', timeout: 45 } });
  await SCENE_ACTIONS.set_white_noise(service, { fields: { device, state: 'off' } });
  assert.deepEqual(
    cloud.commands.map((c) => c.params),
    [
      { state: 'on', timeout_min: 30 },
      { state: 'on', timeout_min: 45 },
      { state: 'off', timeout_min: 30 },
    ],
  );
});

test('refresh_status asks for the status, and an unknown device fails the action', async () => {
  const { service, gladys, cloud } = await startedService();
  const device = deviceExternalId(gladys, SNOO.serialNumber);
  assert.deepEqual(await SCENE_ACTIONS.refresh_status(service, { fields: { device } }), {
    sent: true,
  });
  assert.equal(cloud.commands[0].command, 'send_status');
  await assert.rejects(
    SCENE_ACTIONS.refresh_status(service, { fields: { device: 'x' } }),
    /Unknown Snoo/,
  );
});
