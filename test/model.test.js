import { test } from 'node:test';
import assert from 'node:assert/strict';
import { levelOf, parseActivityState } from '../src/snoo/model.js';
import { activityState } from './helpers.js';

const machine = (up, down, state = 'BASELINE') => ({
  up_transition: up,
  down_transition: down,
  state,
});

test('the level is derived from the transitions around it', () => {
  assert.equal(levelOf(machine('NONE', 'NONE', 'ONLINE')), 0);
  assert.equal(levelOf(machine('LEVEL1', 'NONE')), 1);
  assert.equal(levelOf(machine('LEVEL2', 'BASELINE', 'LEVEL1')), 2);
  assert.equal(levelOf(machine('LEVEL3', 'LEVEL1', 'LEVEL2')), 3);
  assert.equal(levelOf(machine('LEVEL4', 'LEVEL2', 'LEVEL3')), 4);
  assert.equal(levelOf(machine('NONE', 'LEVEL3', 'LEVEL4')), 5);
});

test('parseActivityState normalizes a payload, string or object', () => {
  const parsed = parseActivityState(
    JSON.stringify(
      activityState({
        state_machine: { hold: 'on', sticky_white_noise: 'on', time_left: 120 },
        right_safety_clip: 0,
      }),
    ),
  );
  assert.deepEqual(parsed, {
    event: 'activity',
    state: 'baseline',
    level: 1,
    running: true,
    hold: true,
    whiteNoise: true,
    timeLeft: 120,
    leftClipFastened: true,
    rightClipFastened: false,
  });
});

test('a message that is not a state is ignored', () => {
  assert.equal(parseActivityState('not json'), null);
  assert.equal(parseActivityState({ command: 'send_status' }), null);
});

test('no timer reads as 0 seconds left', () => {
  assert.equal(parseActivityState(activityState()).timeLeft, 0);
});
