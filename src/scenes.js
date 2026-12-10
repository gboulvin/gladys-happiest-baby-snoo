// -----------------------------------------------------------------------------
// Scene actions: operations a scene author places in a scene. Each one is
// declared in the manifest `scene_actions` (same keys) and registered by
// index.js with `gladys.onSceneAction`. `fields` arrive resolved; a
// `"source": "devices"` field is the external_id of the chosen bassinet.
// Throwing fails this action only (e.g. the Snoo is offline).
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { LEVEL_OPTION_TO_NUMBER } from './snoo/model.js';

const logger = createLogger({ name: 'scenes' });

export const SCENE_ACTIONS = {
  async set_level(service, { fields }) {
    const level = LEVEL_OPTION_TO_NUMBER[fields.level];
    if (level === undefined) {
      throw new Error(`Unknown level "${fields.level}"`);
    }
    logger.info(`Scene action set_level <- ${fields.device} ${fields.level}`);
    await service.setLevel(fields.device, level);
    return { sent: true };
  },

  async set_white_noise(service, { fields }) {
    const on = fields.state === 'on';
    logger.info(`Scene action set_white_noise <- ${fields.device} ${fields.state}`);
    const timeout = fields.timeout === undefined ? undefined : Number(fields.timeout);
    await service.setWhiteNoise(fields.device, on, timeout);
    return { sent: true };
  },

  async refresh_status(service, { fields }) {
    logger.info(`Scene action refresh_status <- ${fields.device}`);
    await service.refresh(fields.device);
    return { sent: true };
  },
};
