// -----------------------------------------------------------------------------
// Integration configuration, filled in by the user in Gladys from the
// `config_schema` of the manifest. Defaults MUST stay consistent with the
// manifest `default` values (checked by test/manifest.test.js).
// -----------------------------------------------------------------------------

export const DEFAULT_CONFIG = {
  email: '',
  password: '',
  // Minutes the white noise stays on when it is switched on from Gladys.
  white_noise_timeout: 15,
};

// The Snoo accepts timeouts by steps of 5 minutes, from 5 to 180.
const TIMEOUT_STEP = 5;
const TIMEOUT_MIN = 5;
const TIMEOUT_MAX = 180;

/**
 * Merge the user config with the defaults.
 * @param {Record<string, unknown>} raw config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  const timeout = Number(raw.white_noise_timeout ?? DEFAULT_CONFIG.white_noise_timeout);
  const stepped = Math.round(timeout / TIMEOUT_STEP) * TIMEOUT_STEP;
  return {
    ...DEFAULT_CONFIG,
    ...raw,
    email: String(raw.email ?? '').trim(),
    password: String(raw.password ?? ''),
    white_noise_timeout: Number.isFinite(stepped)
      ? Math.min(TIMEOUT_MAX, Math.max(TIMEOUT_MIN, stepped))
      : DEFAULT_CONFIG.white_noise_timeout,
  };
}
