// -----------------------------------------------------------------------------
// Minimal MQTT 3.1 client over WebSocket, for the AWS IoT endpoint of the Snoo.
//
// The SDK is the only runtime dependency of the integration, so instead of an
// MQTT library this file speaks the three packets the Snoo needs: CONNECT,
// SUBSCRIBE and PUBLISH at QoS 0 (plus PINGREQ to keep the socket alive).
// The WebSocket class is injectable so the tests never touch the network.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';

const logger = createLogger({ name: 'mqtt' });

const TYPE = { CONNECT: 1, CONNACK: 2, PUBLISH: 3, PUBACK: 4, SUBSCRIBE: 8, PINGREQ: 12 };
const KEEP_ALIVE_S = 60;

function encodeLength(length) {
  const bytes = [];
  let rest = length;
  do {
    let digit = rest % 128;
    rest = Math.floor(rest / 128);
    if (rest > 0) {
      digit |= 0x80;
    }
    bytes.push(digit);
  } while (rest > 0);
  return Buffer.from(bytes);
}

const utf8 = (text) => {
  const body = Buffer.from(text, 'utf8');
  const prefix = Buffer.alloc(2);
  prefix.writeUInt16BE(body.length);
  return Buffer.concat([prefix, body]);
};

function packet(firstByte, body = Buffer.alloc(0)) {
  return Buffer.concat([Buffer.from([firstByte]), encodeLength(body.length), body]);
}

export function encodeConnect({ clientId, username }) {
  const keepAlive = Buffer.alloc(2);
  keepAlive.writeUInt16BE(KEEP_ALIVE_S);
  // Protocol "MQIsdp" level 3 (MQTT 3.1), flags: clean session + user name.
  return packet(
    TYPE.CONNECT << 4,
    Buffer.concat([
      utf8('MQIsdp'),
      Buffer.from([3, 0x82]),
      keepAlive,
      utf8(clientId),
      utf8(username),
    ]),
  );
}

export function encodeSubscribe(packetId, topic) {
  const id = Buffer.alloc(2);
  id.writeUInt16BE(packetId);
  return packet((TYPE.SUBSCRIBE << 4) | 0x02, Buffer.concat([id, utf8(topic), Buffer.from([0])]));
}

export function encodePublish(topic, payload) {
  return packet(TYPE.PUBLISH << 4, Buffer.concat([utf8(topic), Buffer.from(payload, 'utf8')]));
}

export const encodePing = () => packet(TYPE.PINGREQ << 4);

/**
 * Split a byte stream into MQTT packets. Returns the complete packets and the
 * bytes left over for the next chunk.
 */
export function decodePackets(buffer) {
  const packets = [];
  let offset = 0;
  while (buffer.length - offset >= 2) {
    let length = 0;
    let multiplier = 1;
    let cursor = offset + 1;
    let digit;
    do {
      if (cursor >= buffer.length) {
        return { packets, rest: buffer.subarray(offset) };
      }
      digit = buffer[cursor];
      cursor += 1;
      length += (digit & 0x7f) * multiplier;
      multiplier *= 128;
    } while (digit & 0x80);
    if (buffer.length - cursor < length) {
      break;
    }
    const first = buffer[offset];
    packets.push({
      type: first >> 4,
      flags: first & 0x0f,
      body: buffer.subarray(cursor, cursor + length),
    });
    offset = cursor + length;
  }
  return { packets, rest: buffer.subarray(offset) };
}

function parsePublish({ flags, body }) {
  const topicLength = body.readUInt16BE(0);
  const topic = body.toString('utf8', 2, 2 + topicLength);
  const qos = (flags >> 1) & 0x03;
  const payloadStart = 2 + topicLength + (qos > 0 ? 2 : 0);
  return {
    topic,
    qos,
    packetId: qos > 0 ? body.readUInt16BE(2 + topicLength) : undefined,
    payload: body.toString('utf8', payloadStart),
  };
}

/**
 * One MQTT session. `connect()` resolves once subscribed, `publish()` sends a
 * message, `onMessage` receives `(topic, payload)`, `onClose` fires when the
 * socket drops (the caller decides whether to reconnect).
 */
export class MqttSession {
  constructor({ url, token, clientId, username, topic, WebSocketImpl = globalThis.WebSocket }) {
    this.url = url;
    this.token = token;
    this.clientId = clientId;
    this.username = username;
    this.topic = topic;
    this.WebSocketImpl = WebSocketImpl;
    this.onMessage = () => {};
    this.onClose = () => {};
    this.pending = Buffer.alloc(0);
    this.ping = null;
    this.closed = false;
  }

  connect(timeoutMs = 15_000) {
    return new Promise((resolve, reject) => {
      const socket = new this.WebSocketImpl(this.url, {
        protocols: ['mqtt'],
        headers: { token: this.token },
      });
      socket.binaryType = 'arraybuffer';
      this.socket = socket;
      let settled = false;
      const settle = (fn, value) => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          fn(value);
        }
      };
      const timer = setTimeout(() => {
        settle(reject, new Error('MQTT connection timed out'));
        this.close();
      }, timeoutMs);

      socket.onopen = () => {
        socket.send(encodeConnect({ clientId: this.clientId, username: this.username }));
      };
      socket.onerror = () => settle(reject, new Error('MQTT socket error'));
      socket.onclose = () => {
        this.stopPing();
        settle(reject, new Error('MQTT socket closed'));
        if (!this.closed) {
          this.closed = true;
          this.onClose();
        }
      };
      socket.onmessage = (event) => {
        const data = Buffer.from(event.data);
        const { packets, rest } = decodePackets(Buffer.concat([this.pending, data]));
        this.pending = rest;
        for (const received of packets) {
          this.handle(
            received,
            () => settle(resolve),
            (err) => settle(reject, err),
          );
        }
      };
    });
  }

  handle(received, onReady, onFail) {
    if (received.type === TYPE.CONNACK) {
      const code = received.body[1];
      if (code !== 0) {
        onFail(new Error(`MQTT connection refused (code ${code})`));
        return;
      }
      this.send(encodeSubscribe(1, this.topic));
      this.ping = setInterval(() => this.send(encodePing()), (KEEP_ALIVE_S * 1000) / 2);
      this.ping.unref?.();
      onReady();
    } else if (received.type === TYPE.PUBLISH) {
      const message = parsePublish(received);
      if (message.qos === 1) {
        const ack = Buffer.alloc(2);
        ack.writeUInt16BE(message.packetId);
        this.send(packet(TYPE.PUBACK << 4, ack));
      }
      try {
        this.onMessage(message.topic, message.payload);
      } catch (err) {
        logger.error('MQTT message handler failed', err);
      }
    }
  }

  send(bytes) {
    this.socket?.send(bytes);
  }

  publish(topic, payload) {
    this.send(encodePublish(topic, payload));
  }

  stopPing() {
    clearInterval(this.ping);
    this.ping = null;
  }

  close() {
    this.closed = true;
    this.stopPing();
    try {
      this.socket?.close();
    } catch {
      // Already closed.
    }
  }
}
