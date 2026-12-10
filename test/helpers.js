// Test doubles for the Snoo cloud: no network, ever.

import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { SnooService } from '../src/snoo/service.js';
import { normalizeConfig } from '../src/config.js';

export const SNOO = {
  serialNumber: 'ABC123',
  name: 'Nursery Snoo',
  firmwareVersion: '1.0',
  thingName: 'thing-abc123',
  endpoint: 'iot.example.test',
};

// Machine states as the cloud sends them (`activity_state`).
export function activityState(overrides = {}) {
  return {
    event: 'activity',
    system_state: 'normal',
    left_safety_clip: 1,
    right_safety_clip: 1,
    state_machine: {
      state: 'BASELINE',
      up_transition: 'LEVEL1',
      down_transition: 'NONE',
      hold: 'off',
      sticky_white_noise: 'off',
      time_left: -1,
      ...overrides.state_machine,
    },
    ...Object.fromEntries(Object.entries(overrides).filter(([k]) => k !== 'state_machine')),
  };
}

/** A SnooCloud stand-in: records the commands, lets tests push states. */
export class FakeCloud {
  constructor() {
    this.commands = [];
    this.closed = false;
    this.listeners = new Map();
  }

  async getDevices() {
    return [SNOO];
  }

  watch(device, onData) {
    this.listeners.set(device.serialNumber, onData);
  }

  push(state, serial = SNOO.serialNumber) {
    return this.listeners.get(serial)(state);
  }

  publishCommand(serial, command, params = {}) {
    this.commands.push({ serial, command, params });
  }

  close() {
    this.closed = true;
  }
}

export async function startedService(configOverrides = {}) {
  const gladys = createFakeGladys();
  const cloud = new FakeCloud();
  const service = new SnooService(gladys, { cloudFactory: () => cloud });
  const config = normalizeConfig({ email: 'a@b.test', password: 'secret', ...configOverrides });
  await service.start(config);
  return { gladys, cloud, service, config };
}
