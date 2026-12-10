// Registry of the integration's devices: a single type, the Snoo bassinet
// (see bassinet.js). Kept as a module so index.js and the tests share it.
export { DEVICE_TYPE, FEATURE, buildDevice } from './bassinet.js';
export { SCENE_TRIGGER_KEYS } from '../snoo/service.js';
