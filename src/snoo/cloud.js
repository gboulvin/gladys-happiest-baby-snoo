// -----------------------------------------------------------------------------
// Client of the Happiest Baby cloud (the API the Snoo app uses, as documented
// by the `python-snoo` library behind Home Assistant's integration):
//   - AWS Cognito: e-mail + password -> tokens (refreshed before they expire);
//   - REST: the list of the account's Snoo bassinets;
//   - AWS IoT MQTT over WebSocket: live state in, commands out.
// `fetchImpl` and `WebSocketImpl` are injectable: the tests stay offline.
// -----------------------------------------------------------------------------

import { randomUUID } from 'node:crypto';
import { createLogger } from '@gladysassistant/integration-sdk';
import { MqttSession } from './mqtt.js';
import { parseActivityState } from './model.js';

const logger = createLogger({ name: 'snoo-cloud' });

const COGNITO_URL = 'https://cognito-idp.us-east-1.amazonaws.com/';
const COGNITO_CLIENT_ID = '6kqofhc8hm394ielqdkvli0oea';
const DEVICES_URL = 'https://api-us-east-1-prod.happiestbaby.com/hds/me/v11/devices';
const MQTT_USERNAME = '?SDK=iOS&Version=2.40.1';
const TOKEN_MARGIN_MS = 5 * 60 * 1000;
const RECONNECT_MIN_MS = 5_000;
const RECONNECT_MAX_MS = 5 * 60 * 1000;
// `fetch` alone waits up to 5 minutes for a silent server.
const REQUEST_TIMEOUT_MS = 15_000;

export class SnooAuthError extends Error {}

export class SnooCloud {
  constructor({ email, password, fetchImpl = globalThis.fetch, WebSocketImpl } = {}) {
    this.email = email;
    this.password = password;
    this.fetch = fetchImpl;
    this.WebSocketImpl = WebSocketImpl;
    this.tokens = null;
    this.sessions = new Map(); // serial -> { device, onData, onStatus, session, timer, attempts }
    this.stopped = false;
  }

  async cognito(authFlow, authParameters) {
    const response = await this.fetch(COGNITO_URL, {
      method: 'POST',
      headers: {
        'x-amz-target': 'AWSCognitoIdentityProviderService.InitiateAuth',
        'content-type': 'application/x-amz-json-1.1',
        accept: 'application/json',
        'user-agent': 'okhttp/4.12.0',
      },
      body: JSON.stringify({
        AuthFlow: authFlow,
        AuthParameters: authParameters,
        ClientId: COGNITO_CLIENT_ID,
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    const body = await response.json().catch((err) => {
      // A body cut by the deadline is not an empty answer.
      if (err?.name === 'TimeoutError') throw err;
      return {};
    });
    if (!response.ok || !body.AuthenticationResult) {
      if (body.__type?.includes('NotAuthorized') || body.__type?.includes('UserNotFound')) {
        throw new SnooAuthError('Invalid e-mail or password');
      }
      throw new Error(`Snoo authentication failed (HTTP ${response.status})`);
    }
    return body.AuthenticationResult;
  }

  storeTokens(result) {
    this.tokens = {
      idToken: result.IdToken,
      refreshToken: result.RefreshToken ?? this.tokens?.refreshToken,
      expiresAt: Date.now() + Number(result.ExpiresIn ?? 3600) * 1000,
    };
  }

  async login() {
    this.storeTokens(
      await this.cognito('USER_PASSWORD_AUTH', { USERNAME: this.email, PASSWORD: this.password }),
    );
  }

  /** A valid id token: refreshed shortly before it expires, or logged in again. */
  async idToken() {
    if (!this.tokens) {
      await this.login();
    } else if (Date.now() > this.tokens.expiresAt - TOKEN_MARGIN_MS) {
      try {
        this.storeTokens(
          await this.cognito('REFRESH_TOKEN_AUTH', { REFRESH_TOKEN: this.tokens.refreshToken }),
        );
      } catch (err) {
        logger.warn(`Token refresh failed, logging in again: ${err.message}`);
        await this.login();
      }
    }
    return this.tokens.idToken;
  }

  /** The Snoo bassinets of the account. */
  async getDevices() {
    const token = await this.idToken();
    const response = await this.fetch(DEVICES_URL, {
      headers: { authorization: `Bearer ${token}`, accept: 'application/json' },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) {
      throw new Error(`Snoo device list failed (HTTP ${response.status})`);
    }
    const body = await response.json();
    return (body.snoo ?? []).map((snoo) => ({
      serialNumber: String(snoo.serialNumber),
      name: snoo.name || 'Snoo',
      firmwareVersion: snoo.firmwareVersion,
      thingName: snoo.awsIoT?.thingName,
      endpoint: snoo.awsIoT?.clientEndpoint,
    }));
  }

  /**
   * Keep a live MQTT session on a bassinet: `onData(parsedState)` for every
   * state it reports, `onStatus(connected)` on every change of the link.
   * Reconnects with a growing delay until `close()`.
   */
  watch(device, onData, onStatus = () => {}) {
    const entry = { device, onData, onStatus, session: null, timer: null, attempts: 0 };
    this.sessions.set(device.serialNumber, entry);
    this.openSession(entry);
  }

  async openSession(entry) {
    if (this.stopped || !entry.device.endpoint) {
      return;
    }
    try {
      const session = new MqttSession({
        url: `wss://${entry.device.endpoint}:443/mqtt`,
        token: await this.idToken(),
        clientId: `gladys_${randomUUID()}`,
        username: MQTT_USERNAME,
        topic: `${entry.device.thingName}/state_machine/activity_state`,
        WebSocketImpl: this.WebSocketImpl,
      });
      session.onMessage = (_topic, payload) => {
        const state = parseActivityState(payload);
        if (state) {
          entry.onData(state);
        }
      };
      session.onClose = () => {
        entry.session = null;
        entry.onStatus(false);
        this.scheduleReconnect(entry);
      };
      await session.connect();
      entry.session = session;
      entry.attempts = 0;
      entry.onStatus(true);
      // Ask for the current state: the topic only carries changes.
      this.publishCommand(entry.device.serialNumber, 'send_status');
    } catch (err) {
      logger.warn(`Snoo ${entry.device.serialNumber} MQTT connection failed: ${err.message}`);
      entry.session?.close();
      entry.session = null;
      this.scheduleReconnect(entry);
    }
  }

  scheduleReconnect(entry) {
    if (this.stopped || entry.timer) {
      return;
    }
    const delay = Math.min(RECONNECT_MIN_MS * 2 ** entry.attempts, RECONNECT_MAX_MS);
    entry.attempts += 1;
    entry.timer = setTimeout(() => {
      entry.timer = null;
      this.openSession(entry);
    }, delay);
    entry.timer.unref?.();
  }

  isConnected(serial) {
    return Boolean(this.sessions.get(serial)?.session);
  }

  /** Send a control command to a bassinet. Throws when the link is down. */
  publishCommand(serial, command, params = {}) {
    const entry = this.sessions.get(serial);
    if (!entry?.session) {
      throw new Error('The Snoo is not connected to the cloud right now.');
    }
    entry.session.publish(
      `${entry.device.thingName}/state_machine/control`,
      JSON.stringify({ ts: Date.now() * 10_000, command, ...params }),
    );
  }

  close() {
    this.stopped = true;
    for (const entry of this.sessions.values()) {
      clearTimeout(entry.timer);
      entry.session?.close();
    }
    this.sessions.clear();
  }
}
