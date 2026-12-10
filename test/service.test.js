import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import {
  buildDevice,
  FEATURE,
  deviceExternalId,
  featureExternalId,
} from '../src/devices/bassinet.js';
import { parseActivityState } from '../src/snoo/model.js';
import { SCENE_TRIGGER_KEYS } from '../src/snoo/service.js';
import { SNOO, activityState, startedService } from './helpers.js';

const parsed = (overrides) => parseActivityState(activityState(overrides));
const stateOf = (gladys, feature) =>
  gladys.fake.states.filter((s) => s.device_feature_external_id.endsWith(`:${feature}`)).at(-1)
    ?.state;
const textOf = (gladys, feature) =>
  gladys.fake.states.filter((s) => s.device_feature_external_id.endsWith(`:${feature}`)).at(-1)
    ?.text;

test('every feature carries the columns Gladys needs, and the fake accepts the payload', async () => {
  const gladys = createFakeGladys();
  const device = buildDevice(gladys, SNOO);
  for (const feature of device.features) {
    for (const column of ['name', 'min', 'max', 'read_only', 'has_feedback']) {
      assert.notEqual(feature[column], undefined, `${feature.external_id}: ${column}`);
    }
    assert.ok(feature.min <= feature.max);
  }
  await gladys.publishDiscoveredDevices([device]);
  assert.equal(gladys.fake.discoveredDevices.length, 1);
});

test('the external id is built from the serial number, not from the name', () => {
  const gladys = createFakeGladys();
  const renamed = buildDevice(gladys, { ...SNOO, name: 'Other name' });
  assert.equal(renamed.external_id, deviceExternalId(gladys, SNOO.serialNumber));
  assert.ok(renamed.external_id.endsWith(SNOO.serialNumber));
});

test('without credentials the service reports it and stays idle', async () => {
  const { service, gladys } = await startedService({ email: '', password: '' });
  assert.equal(service.cloud, null);
  assert.equal(gladys.fake.connectionStatus?.connected ?? false, false);
  assert.deepEqual(service.discoveredDevices(), []);
});

test('a state from the cloud is published feature by feature', async () => {
  const { service, gladys, cloud } = await startedService();
  await cloud.push(
    parsed({
      state_machine: { hold: 'on', sticky_white_noise: 'on', time_left: 90 },
      left_safety_clip: 0,
    }),
  );
  assert.equal(stateOf(gladys, FEATURE.RUNNING), 1);
  assert.equal(stateOf(gladys, FEATURE.LEVEL), 1);
  assert.equal(stateOf(gladys, FEATURE.HOLD), 1);
  assert.equal(stateOf(gladys, FEATURE.WHITE_NOISE), 1);
  assert.equal(stateOf(gladys, FEATURE.TIME_LEFT), 90);
  assert.equal(stateOf(gladys, FEATURE.LEFT_CLIP), 1, 'an unfastened clip reads open');
  assert.equal(stateOf(gladys, FEATURE.RIGHT_CLIP), 0);
  assert.equal(textOf(gladys, FEATURE.STATE), 'baseline');
  assert.equal(service.stateOf(deviceExternalId(gladys, SNOO.serialNumber)).level, 1);
});

test('the first snapshot fires no trigger, a change of state fires one', async () => {
  const { gladys, cloud } = await startedService();
  await cloud.push(parsed());
  assert.equal(gladys.fake.sceneEvents.length, 0);
  await cloud.push(
    parsed({
      state_machine: { state: 'LEVEL1', up_transition: 'LEVEL2', down_transition: 'BASELINE' },
    }),
  );
  assert.equal(gladys.fake.sceneEvents.length, 1);
  assert.deepEqual(gladys.fake.sceneEvents[0], {
    key: 'state_changed',
    data: { device: deviceExternalId(gladys, SNOO.serialNumber), state: 'level1', level: '2' },
  });
});

test('a cry and an opened safety clip fire their triggers once', async () => {
  const { gladys, cloud } = await startedService();
  await cloud.push(parsed());
  await cloud.push(parsed({ event: 'cry' }));
  await cloud.push(parsed({ event: 'cry' }));
  await cloud.push(parsed({ right_safety_clip: 0 }));
  const keys = gladys.fake.sceneEvents.map((e) => e.key);
  assert.deepEqual(keys, ['cry_detected', 'safety_clip_opened']);
  assert.equal(gladys.fake.sceneEvents[1].data.side, 'right');
  for (const key of keys) {
    assert.ok(SCENE_TRIGGER_KEYS.includes(key));
  }
});

test('commands from Gladys become Snoo commands', async () => {
  const { service, gladys, cloud, config } = await startedService();
  const device = { external_id: deviceExternalId(gladys, SNOO.serialNumber) };
  const feature = (key) => ({ external_id: featureExternalId(gladys, SNOO.serialNumber, key) });
  await cloud.push(parsed());

  await service.setValue(device, feature(FEATURE.LEVEL), 3);
  await service.setValue(device, feature(FEATURE.RUNNING), 0);
  await service.setValue(device, feature(FEATURE.RUNNING), 1);
  await service.setValue(device, feature(FEATURE.HOLD), 1);
  await service.setValue(device, feature(FEATURE.WHITE_NOISE), 1);

  assert.deepEqual(
    cloud.commands.map(({ command, params }) => [command, params]),
    [
      ['go_to_state', { state: 'LEVEL2', hold: 'off' }],
      ['go_to_state', { state: 'ONLINE', hold: 'off' }],
      ['start_snoo', {}],
      ['go_to_state', { state: 'BASELINE', hold: 'on' }],
      ['set_sticky_white_noise', { state: 'on', timeout_min: config.white_noise_timeout }],
    ],
  );
  await assert.rejects(service.setValue(device, feature(FEATURE.STATE), 1), /cannot be controlled/);
  await assert.rejects(
    service.setValue({ external_id: 'nope' }, feature(FEATURE.LEVEL), 1),
    /Unknown Snoo/,
  );
});

test('holding the level of a stopped Snoo is refused', async () => {
  const { service, gladys } = await startedService();
  const device = { external_id: deviceExternalId(gladys, SNOO.serialNumber) };
  await assert.rejects(
    service.setValue(
      device,
      { external_id: featureExternalId(gladys, SNOO.serialNumber, FEATURE.HOLD) },
      1,
    ),
    /Start the Snoo/,
  );
});

test('refresh asks the Snoo for its status', async () => {
  const { service, gladys, cloud } = await startedService();
  await service.refresh(deviceExternalId(gladys, SNOO.serialNumber));
  assert.equal(cloud.commands[0].command, 'send_status');
});

test('stopping the service closes the cloud session', async () => {
  const { service, cloud } = await startedService();
  service.stop();
  assert.equal(cloud.closed, true);
  assert.equal(service.snoos.size, 0);
});
