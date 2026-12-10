import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  MqttSession,
  decodePackets,
  encodeConnect,
  encodePublish,
  encodeSubscribe,
} from '../src/snoo/mqtt.js';

test('CONNECT announces MQTT 3.1, a clean session and a user name', () => {
  const bytes = encodeConnect({ clientId: 'cid', username: 'user' });
  assert.equal(bytes[0], 0x10);
  const [packet] = decodePackets(bytes).packets;
  assert.equal(packet.body.toString('latin1', 2, 8), 'MQIsdp');
  assert.equal(packet.body[8], 3, 'protocol level 3');
  assert.equal(packet.body[9], 0x82, 'clean session + user name flags');
});

test('SUBSCRIBE and PUBLISH round-trip through the decoder', () => {
  const sub = decodePackets(encodeSubscribe(1, 'thing/state')).packets[0];
  assert.equal(sub.type, 8);
  assert.equal(sub.flags, 2);
  const pub = decodePackets(encodePublish('a/b', '{"x":1}')).packets[0];
  assert.equal(pub.type, 3);
  assert.equal(pub.body.toString('utf8', 2, 5), 'a/b');
  assert.equal(pub.body.toString('utf8', 5), '{"x":1}');
});

test('the decoder keeps a partial packet for the next chunk and handles long payloads', () => {
  const payload = 'x'.repeat(300); // 2-byte remaining length
  const whole = encodePublish('t', payload);
  const first = decodePackets(whole.subarray(0, 10));
  assert.equal(first.packets.length, 0);
  const second = decodePackets(Buffer.concat([first.rest, whole.subarray(10), whole]));
  assert.equal(second.packets.length, 2);
  assert.equal(second.packets[0].body.length, 303);
});

class FakeSocket {
  constructor(url, options) {
    this.url = url;
    this.options = options;
    this.sent = [];
    FakeSocket.last = this;
    setImmediate(() => this.onopen());
  }
  send(bytes) {
    this.sent.push(Buffer.from(bytes));
  }
  close() {
    this.onclose?.();
  }
  receive(bytes) {
    this.onmessage({ data: bytes });
  }
}

test('a session connects, subscribes, receives messages and acks QoS 1', async () => {
  const session = new MqttSession({
    url: 'wss://iot.test:443/mqtt',
    token: 'tok',
    clientId: 'cid',
    username: 'u',
    topic: 'thing/state',
    WebSocketImpl: FakeSocket,
  });
  const messages = [];
  session.onMessage = (topic, payload) => messages.push([topic, payload]);
  const connecting = session.connect();
  await new Promise((resolve) => setImmediate(resolve));
  const socket = FakeSocket.last;
  assert.deepEqual(socket.options.headers, { token: 'tok' });
  assert.equal(socket.sent[0][0], 0x10);
  socket.receive(Uint8Array.from([0x20, 0x02, 0x00, 0x00]));
  await connecting;
  assert.equal(decodePackets(socket.sent[1]).packets[0].type, 8, 'subscribed after CONNACK');

  socket.receive(encodePublish('thing/state', '{"a":1}'));
  assert.deepEqual(messages, [['thing/state', '{"a":1}']]);

  const qos1 = Buffer.concat([
    Buffer.from([0x32, 2 + 1 + 2 + 2]),
    Buffer.from([0, 1]),
    Buffer.from('t'),
    Buffer.from([0, 7]),
    Buffer.from('hi'),
  ]);
  socket.receive(qos1);
  assert.equal(decodePackets(socket.sent.at(-1)).packets[0].type, 4, 'PUBACK');
  session.close();
});

test('a refused CONNECT rejects the connection', async () => {
  const session = new MqttSession({
    url: 'wss://iot.test',
    token: 't',
    clientId: 'c',
    username: 'u',
    topic: 't',
    WebSocketImpl: FakeSocket,
  });
  const connecting = session.connect();
  await new Promise((resolve) => setImmediate(resolve));
  FakeSocket.last.receive(Uint8Array.from([0x20, 0x02, 0x00, 0x05]));
  await assert.rejects(connecting, /refused/);
  session.close();
});
