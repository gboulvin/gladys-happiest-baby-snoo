// -----------------------------------------------------------------------------
// The running integration: one cloud session, the bassinets it found, their
// last known state. It publishes the states to Gladys, fires the scene
// triggers and relays the commands. index.js only wires it to the SDK.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';
import { SnooCloud } from './cloud.js';
import { SNOO_EVENTS } from './model.js';
import {
  DEVICE_TYPE,
  buildDevice,
  commandFor,
  COMMANDS,
  deviceExternalId,
  featureExternalId,
  FEATURE,
  statesOf,
} from '../devices/bassinet.js';

const logger = createLogger({ name: 'snoo' });

// Scene triggers fired here: each one is declared in the manifest.
export const TRIGGERS = {
  STATE_CHANGED: 'state_changed',
  CRY_DETECTED: 'cry_detected',
  SAFETY_CLIP_OPENED: 'safety_clip_opened',
};
export const SCENE_TRIGGER_KEYS = Object.values(TRIGGERS);

const MISSING_CREDENTIALS = {
  en: 'Enter your Happiest Baby e-mail and password in the configuration.',
  fr: 'Renseignez votre e-mail et votre mot de passe Happiest Baby dans la configuration.',
  de: 'Geben Sie Ihre Happiest-Baby-E-Mail und Ihr Passwort in der Konfiguration ein.',
  es: 'Introduce tu correo y contraseña de Happiest Baby en la configuración.',
};
const LOGIN_FAILED = {
  en: 'Login to Happiest Baby failed: check the e-mail and password.',
  fr: 'Connexion à Happiest Baby impossible : vérifiez l’e-mail et le mot de passe.',
  de: 'Anmeldung bei Happiest Baby fehlgeschlagen: E-Mail und Passwort prüfen.',
  es: 'Error al iniciar sesión en Happiest Baby: revisa el correo y la contraseña.',
};

export class SnooService {
  constructor(gladys, { cloudFactory = (options) => new SnooCloud(options) } = {}) {
    this.gladys = gladys;
    this.cloudFactory = cloudFactory;
    this.cloud = null;
    this.snoos = new Map(); // serial -> { serialNumber, name, ... }
    this.states = new Map(); // serial -> last parsed state
    this.config = null;
    // Called after each published state (index.js nudges the dashboard widget).
    this.onChange = () => {};
  }

  /** (Re)connect with the given config. Resolves `true` when logged in. */
  async start(config) {
    this.stop();
    this.config = config;
    if (!config.email || !config.password) {
      await this.gladys.setConnectionStatus(false, MISSING_CREDENTIALS);
      return false;
    }
    const cloud = this.cloudFactory({ email: config.email, password: config.password });
    try {
      const devices = await cloud.getDevices();
      this.cloud = cloud;
      this.snoos = new Map(devices.map((snoo) => [snoo.serialNumber, snoo]));
    } catch (err) {
      // Never log the credentials: the message only carries the HTTP status.
      logger.error(`Snoo cloud login failed: ${err.message}`);
      cloud.close();
      await this.gladys.setConnectionStatus(false, LOGIN_FAILED);
      return false;
    }
    for (const snoo of this.snoos.values()) {
      cloud.watch(snoo, (state) => this.handleState(snoo.serialNumber, state));
    }
    await this.gladys.setConnectionStatus(true);
    return true;
  }

  stop() {
    this.cloud?.close();
    this.cloud = null;
    this.snoos = new Map();
    this.states = new Map();
  }

  discoveredDevices() {
    return [...this.snoos.values()].map((snoo) => buildDevice(this.gladys, snoo));
  }

  serialOf(externalId) {
    return [...this.snoos.keys()].find(
      (serial) => deviceExternalId(this.gladys, serial) === externalId,
    );
  }

  /** Last known state of a bassinet, by device external_id. */
  stateOf(externalId) {
    return this.states.get(this.serialOf(externalId));
  }

  async handleState(serial, state) {
    const previous = this.states.get(serial);
    this.states.set(serial, state);
    const device = deviceExternalId(this.gladys, serial);
    try {
      // publishChangedStates only sends what changed: the Snoo reports often.
      await this.gladys.publishChangedStates(statesOf(this.gladys, serial, state), {
        heartbeat: 30 * 60 * 1000,
      });
      this.onChange();
      // A text state is not part of publishChangedStates: diff it by hand.
      if (previous?.state !== state.state) {
        await this.gladys.publishState(featureExternalId(this.gladys, serial, FEATURE.STATE), {
          text: state.state,
        });
      }
      // The first snapshot after a (re)connection is not a change.
      if (!previous) {
        return;
      }
      if (previous.state !== state.state) {
        await this.fire(TRIGGERS.STATE_CHANGED, {
          device,
          state: state.state,
          level: String(state.level),
        });
      }
      if (state.event === SNOO_EVENTS.CRY && previous.event !== SNOO_EVENTS.CRY) {
        await this.fire(TRIGGERS.CRY_DETECTED, { device, state: state.state });
      }
      for (const [side, was, now] of [
        ['left', previous.leftClipFastened, state.leftClipFastened],
        ['right', previous.rightClipFastened, state.rightClipFastened],
      ]) {
        if (was && !now) {
          await this.fire(TRIGGERS.SAFETY_CLIP_OPENED, { device, side });
        }
      }
    } catch (err) {
      logger.error(`Publishing the state of ${DEVICE_TYPE} ${serial} failed`, err);
    }
  }

  fire(key, data) {
    return this.gladys.publishSceneEvent(key, data);
  }

  requireSerial(externalId) {
    const serial = this.serialOf(externalId);
    if (!serial || !this.cloud) {
      throw new Error(`Unknown Snoo ${externalId}`);
    }
    return serial;
  }

  send(serial, { command, params }) {
    this.cloud.publishCommand(serial, command, params);
  }

  /** Command from Gladys on a feature of a bassinet. */
  async setValue(device, feature, value) {
    const serial = this.requireSerial(device.external_id);
    const featureKey = feature.external_id.slice(device.external_id.length + 1);
    this.send(serial, commandFor(featureKey, value, this.states.get(serial), this.config));
  }

  /** Ask a bassinet to report its state again. */
  async refresh(externalId) {
    this.send(this.requireSerial(externalId), COMMANDS.status());
  }

  /** Scene action: set the rocking level (0..5) of a bassinet. */
  async setLevel(externalId, level) {
    const serial = this.requireSerial(externalId);
    this.send(serial, COMMANDS.level(level, this.states.get(serial)?.hold === true));
  }

  /** Scene action: switch the white noise on or off. */
  async setWhiteNoise(externalId, on, timeoutMin) {
    const serial = this.requireSerial(externalId);
    const timeout = timeoutMin ?? this.config.white_noise_timeout;
    this.send(serial, COMMANDS.whiteNoise(on, timeout));
  }
}
