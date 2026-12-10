// -----------------------------------------------------------------------------
// What the Snoo reports (`activity_state` messages) and what it accepts, in
// the vocabulary of the Happiest Baby cloud. Pure functions: no I/O here.
// -----------------------------------------------------------------------------

// Rocking levels, as a number Gladys can store: 0 = stopped, 1 = baseline,
// 2..5 = levels 1 to 4. Order matters: the index is the numeric value.
export const LEVELS = ['ONLINE', 'BASELINE', 'LEVEL1', 'LEVEL2', 'LEVEL3', 'LEVEL4'];

// Keys of the scene action `set_level` options.
export const LEVEL_OPTION_TO_NUMBER = {
  stop: 0,
  baseline: 1,
  level1: 2,
  level2: 3,
  level3: 4,
  level4: 5,
};

export const SNOO_EVENTS = { CRY: 'cry', SAFETY_CLIP: 'safety_clip' };

/**
 * Numeric level of a state machine. The cloud does not send the level, only
 * the transitions around it, which is what the Home Assistant integration
 * relies on too.
 */
export function levelOf(machine) {
  const up = machine.up_transition;
  const down = machine.down_transition;
  if (up === 'NONE' && down === 'NONE') {
    return 0;
  }
  const upIndex = LEVELS.indexOf(up);
  if (upIndex > 1) {
    return upIndex - 1;
  }
  if (down === 'LEVEL3') {
    return 5;
  }
  // WEANING_BASELINE or a transient state: fall back on the state itself.
  const own = LEVELS.indexOf(machine.state);
  if (own >= 0) {
    return own;
  }
  return machine.state === 'WEANING_BASELINE' ? 1 : 0;
}

/**
 * Normalize an `activity_state` payload. Returns `null` for a message that is
 * not a state (command echoes, empty objects...).
 */
export function parseActivityState(payload) {
  let data;
  try {
    data = typeof payload === 'string' ? JSON.parse(payload) : payload;
  } catch {
    return null;
  }
  const machine = data?.state_machine;
  if (!machine || typeof data.system_state !== 'string') {
    return null;
  }
  const level = levelOf(machine);
  return {
    event: data.event ?? null,
    state: String(machine.state ?? 'NONE').toLowerCase(),
    level,
    running: level > 0,
    hold: machine.hold === 'on',
    whiteNoise: machine.sticky_white_noise === 'on',
    // -1 = no timer running.
    timeLeft: Number(machine.time_left) > 0 ? Number(machine.time_left) : 0,
    // The cloud sends 1 for a fastened clip.
    leftClipFastened: Number(data.left_safety_clip) === 1,
    rightClipFastened: Number(data.right_safety_clip) === 1,
  };
}
