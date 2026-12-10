import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { ACTIONS, SNOO_STATUS_WIDGET, WIDGETS, refreshWidgets } from '../src/widgets.js';
import { parseActivityState } from '../src/snoo/model.js';
import { SNOO, activityState, startedService } from './helpers.js';
import { deviceExternalId } from '../src/devices/bassinet.js';

const widget = WIDGETS[SNOO_STATUS_WIDGET];
const getContent = (gladys, service) =>
  widget.get(gladys, { settings: {}, language: 'en', service });

test('the content is valid with a running Snoo, a stopped one and none', async () => {
  const { gladys, service, cloud } = await startedService();
  assert.deepEqual(validateWidgetContent(await getContent(gladys, service)), []);
  await cloud.push(parseActivityState(activityState()));
  assert.deepEqual(validateWidgetContent(await getContent(gladys, service)), []);
  service.stop();
  const empty = await getContent(gladys, service);
  assert.deepEqual(validateWidgetContent(empty), []);
});

test('the live tiles reference features the integration publishes', async () => {
  const { gladys, service } = await startedService();
  const published = new Set(
    service.discoveredDevices().flatMap((d) => d.features.map((f) => f.external_id)),
  );
  const tiles = (await getContent(gladys, service)).components.filter((c) => c.device_feature);
  assert.ok(tiles.length > 0);
  for (const tile of tiles) {
    assert.ok(published.has(tile.device_feature), tile.device_feature);
  }
});

test('the buttons follow the state and every action is handled with a short toast', async () => {
  const { gladys, service, cloud } = await startedService();
  const buttonKeys = async () =>
    (await getContent(gladys, service)).components
      .filter((c) => c.type === 'button')
      .map((c) => c.action.key);
  assert.deepEqual(await buttonKeys(), [ACTIONS.START, ACTIONS.WHITE_NOISE_ON]);
  await cloud.push(
    parseActivityState(activityState({ state_machine: { sticky_white_noise: 'on' } })),
  );
  assert.deepEqual(await buttonKeys(), [ACTIONS.STOP, ACTIONS.WHITE_NOISE_OFF]);

  const device = deviceExternalId(gladys, SNOO.serialNumber);
  for (const actionKey of Object.values(ACTIONS)) {
    const message = await widget.action(gladys, { actionKey, params: { device }, service });
    assert.ok(message.en && message.en.length <= 200);
    for (const lang of ['fr', 'de', 'es']) {
      assert.ok(message[lang]);
    }
  }
  assert.equal(cloud.commands.length, Object.values(ACTIONS).length);
});

test('an unknown widget action fails, so the user sees the error', async () => {
  const { gladys, service } = await startedService();
  await assert.rejects(
    widget.action(gladys, { actionKey: 'unknown', params: {}, service }),
    /Unknown widget action/,
  );
});

test('refreshWidgets nudges every widget', () => {
  const fresh = createFakeGladys();
  refreshWidgets(fresh);
  assert.deepEqual(fresh.fake.widgetRefreshes, Object.keys(WIDGETS));
});
