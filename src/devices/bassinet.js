// -----------------------------------------------------------------------------
// Device type: SNOO BASSINET (one device per Snoo of the account).
//
// Features (the key is the suffix of the feature external_id):
//   running      on/off, command   start / stop the rocking
//   level        0..5, command     0 stopped, 1 baseline, 2..5 levels 1 to 4
//   hold         on/off, command   hold the current level (no automatic change)
//   white-noise  on/off, command   sticky white noise
//   state        text, read-only   sleep state: baseline, level1, timeout...
//   time-left    seconds, read-only  before the end of the white noise / session
//   left-clip, right-clip           read-only, 1 = the safety clip is OPEN
//
// The platform id of the device is the serial number of the Snoo: the one
// thing that never changes, whatever the user names the bassinet.
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
  DEVICE_POLL_FREQUENCIES,
} from '@gladysassistant/integration-sdk';
import { LEVELS } from '../snoo/model.js';

export const DEVICE_TYPE = 'snoo';

export const FEATURE = {
  RUNNING: 'running',
  LEVEL: 'level',
  HOLD: 'hold',
  WHITE_NOISE: 'white-noise',
  STATE: 'state',
  TIME_LEFT: 'time-left',
  LEFT_CLIP: 'left-clip',
  RIGHT_CLIP: 'right-clip',
};

// Longest session timer the Snoo reports: a day is a generous ceiling.
const MAX_TIME_LEFT_S = 86_400;

export function deviceExternalId(gladys, serial) {
  return gladys.externalIds(DEVICE_TYPE, serial).device;
}

export function featureExternalId(gladys, serial, feature) {
  return gladys.externalIds(DEVICE_TYPE, serial).feature(feature);
}

const switchFeature = (ids, key, name, readOnly = false) => ({
  name,
  external_id: ids.feature(key),
  category: DEVICE_FEATURE_CATEGORIES.SWITCH,
  type: DEVICE_FEATURE_TYPES.SWITCH.BINARY,
  min: 0,
  max: 1,
  read_only: readOnly,
  has_feedback: true,
  keep_history: true,
});

const clipFeature = (ids, key, name) => ({
  name,
  external_id: ids.feature(key),
  category: DEVICE_FEATURE_CATEGORIES.OPENING_SENSOR,
  type: DEVICE_FEATURE_TYPES.SENSOR.BINARY,
  min: 0,
  max: 1,
  read_only: true,
  has_feedback: false,
  keep_history: true,
});

/** Discovery payload of one bassinet (`snoo` comes from SnooCloud.getDevices). */
export function buildDevice(gladys, snoo) {
  const ids = gladys.externalIds(DEVICE_TYPE, snoo.serialNumber);
  return {
    name: snoo.name,
    external_id: ids.device,
    // The live state arrives over MQTT; the minute poll only asks the Snoo to
    // report again, which also heals a silent link.
    should_poll: true,
    poll_frequency: DEVICE_POLL_FREQUENCIES.EVERY_MINUTES,
    features: [
      switchFeature(ids, FEATURE.RUNNING, 'Rocking'),
      {
        name: 'Rocking level',
        external_id: ids.feature(FEATURE.LEVEL),
        category: DEVICE_FEATURE_CATEGORIES.SWITCH,
        type: DEVICE_FEATURE_TYPES.SWITCH.DIMMER,
        min: 0,
        max: LEVELS.length - 1,
        read_only: false,
        has_feedback: true,
        keep_history: true,
      },
      switchFeature(ids, FEATURE.HOLD, 'Hold level'),
      switchFeature(ids, FEATURE.WHITE_NOISE, 'White noise'),
      {
        name: 'Sleep state',
        external_id: ids.feature(FEATURE.STATE),
        category: DEVICE_FEATURE_CATEGORIES.TEXT,
        type: DEVICE_FEATURE_TYPES.TEXT.TEXT,
        min: 0,
        max: 0,
        read_only: true,
        has_feedback: false,
        keep_history: true,
      },
      {
        name: 'Time left',
        external_id: ids.feature(FEATURE.TIME_LEFT),
        category: DEVICE_FEATURE_CATEGORIES.DURATION,
        type: DEVICE_FEATURE_TYPES.DURATION.INTEGER,
        unit: DEVICE_FEATURE_UNITS.SECONDS,
        min: 0,
        max: MAX_TIME_LEFT_S,
        read_only: true,
        has_feedback: false,
        keep_history: false,
      },
      clipFeature(ids, FEATURE.LEFT_CLIP, 'Left safety clip open'),
      clipFeature(ids, FEATURE.RIGHT_CLIP, 'Right safety clip open'),
    ],
  };
}

/** The numeric states Gladys stores for a parsed Snoo state (the text one is published apart). */
export function statesOf(gladys, serial, snoo) {
  const id = (feature) => featureExternalId(gladys, serial, feature);
  return [
    { device_feature_external_id: id(FEATURE.RUNNING), state: snoo.running ? 1 : 0 },
    { device_feature_external_id: id(FEATURE.LEVEL), state: snoo.level },
    { device_feature_external_id: id(FEATURE.HOLD), state: snoo.hold ? 1 : 0 },
    { device_feature_external_id: id(FEATURE.WHITE_NOISE), state: snoo.whiteNoise ? 1 : 0 },
    { device_feature_external_id: id(FEATURE.TIME_LEFT), state: snoo.timeLeft },
    { device_feature_external_id: id(FEATURE.LEFT_CLIP), state: snoo.leftClipFastened ? 0 : 1 },
    { device_feature_external_id: id(FEATURE.RIGHT_CLIP), state: snoo.rightClipFastened ? 0 : 1 },
  ];
}

/** Commands of the Snoo (what `publishCommand` sends), by intent. */
export const COMMANDS = {
  start: () => ({ command: 'start_snoo', params: {} }),
  stop: () => ({ command: 'go_to_state', params: { state: 'ONLINE', hold: 'off' } }),
  level: (level, hold) =>
    level === 0
      ? COMMANDS.stop()
      : { command: 'go_to_state', params: { state: LEVELS[level], hold: hold ? 'on' : 'off' } },
  whiteNoise: (on, timeoutMin) => ({
    command: 'set_sticky_white_noise',
    params: { state: on ? 'on' : 'off', timeout_min: timeoutMin },
  }),
  status: () => ({ command: 'send_status', params: {} }),
};

/**
 * Translate a Gladys command on a feature into the Snoo command to send.
 * `current` is the last known parsed state (or undefined).
 */
export function commandFor(featureKey, value, current, config) {
  switch (featureKey) {
    case FEATURE.RUNNING:
      return value === 1 ? COMMANDS.start() : COMMANDS.stop();
    case FEATURE.LEVEL:
      return COMMANDS.level(Math.round(value), current?.hold === true);
    case FEATURE.HOLD: {
      if (!current?.running) {
        throw new Error('Start the Snoo before holding its level.');
      }
      return COMMANDS.level(current.level, value === 1);
    }
    case FEATURE.WHITE_NOISE:
      return COMMANDS.whiteNoise(value === 1, config.white_noise_timeout);
    default:
      throw new Error(`The feature "${featureKey}" cannot be controlled.`);
  }
}
