'use strict';

// The local sign-in server for GOG games fixed with UniverseLAN and run under Wine (util/universeLanSignIn.js),
// spoken to as UniverseLAN's client does: ENet commands carrying cereal messages.

const test = require('node:test');
const assert = require('node:assert/strict');
const dgram = require('node:dgram');
const { once } = require('node:events');

const { createSignInProtocol, startSignInServer, messageId } = require('../util/universeLanSignIn.js');

const FROM = '127.0.0.1:50000';
const SENT_TIME = 0x8000;

function datagram(head, ...commands) {
  const header = Buffer.alloc(4);
  header.writeUInt16BE(SENT_TIME | head, 0);
  header.writeUInt16BE(0x1234, 2);
  return Buffer.concat([header, ...commands]);
}

function connectCommand({ peerId = 5, sessions = [255, 255], connectId = 0xcafe1234 } = {}) {
  const out = Buffer.alloc(48);
  out[0] = 0x82;
  out[1] = 0xff;
  out.writeUInt16BE(1, 2);
  out.writeUInt16BE(peerId, 4);
  out[6] = sessions[0];
  out[7] = sessions[1];
  [1400, 65536, 2, 7, 8, 5000, 2, 3].forEach((value, index) => out.writeUInt32BE(value, 8 + index * 4));
  out.writeUInt32BE(connectId, 40);
  return out;
}

const ackOfConnection = () => Buffer.from([1, 0xff, 0, 1, 0, 1, 0, 0]);

function reliable(sequence, data) {
  const head = Buffer.from([0x86, 0, 0, sequence, 0, 0]);
  head.writeUInt16BE(data.length, 4);
  return Buffer.concat([head, data]);
}

function unsequenced(data) {
  const head = Buffer.from([0x49, 0xff, 0, 0, 0, 1, 0, 0]);
  head.writeUInt16BE(data.length, 6);
  return Buffer.concat([head, data]);
}

function message(name, fields = Buffer.alloc(0)) {
  const head = Buffer.alloc(9);
  head[0] = 1;
  head.writeUInt32LE(messageId(name), 1);
  return Buffer.concat([head, fields]);
}

// The commands of a reply, each with the class name of the message it carries.
const NAMES = new Map(['KeyChallengeMessage', 'ConnectionAcceptedMessage', 'PingMessage'].map((name) => [messageId(name), name]));
function parse(reply) {
  const out = [];
  for (let at = 4; at < reply.length; ) {
    const type = reply[at] & 0x0f;
    const size = { 1: 8, 3: 44, 6: 6 }[type];
    const length = type === 6 ? reply.readUInt16BE(at + 4) : 0;
    const data = reply.subarray(at + size, at + size + length);
    out.push({ type, sequence: reply.readUInt16BE(at + 2), raw: reply.subarray(at, at + size), message: length ? NAMES.get(data.readUInt32LE(1)) : '', data });
    at += size + length;
  }
  return out;
}

test('a game connects, is challenged once connected, and is accepted when it answers', () => {
  const lines = [];
  const protocol = createSignInProtocol({ log: (line) => lines.push(line) });
  const verify = protocol.receive(datagram(0xfff, connectCommand()), FROM);
  assert.equal(verify.readUInt16BE(0), SENT_TIME | 5, "sent to the client's own peer id, in the first session");
  const [command] = parse(verify);
  assert.equal(command.type, 3);
  assert.equal(command.raw.readUInt32BE(8), 1392);
  assert.deepEqual([28, 32, 36, 40].map((at) => command.raw.readUInt32BE(at)), [5000, 2, 3, 0xcafe1234], 'the client refuses other values');

  const [challenge] = parse(protocol.receive(datagram(0, ackOfConnection()), FROM));
  assert.equal(challenge.message, 'KeyChallengeMessage');
  assert.equal(challenge.data.length, 25);
  assert.equal(challenge.sequence, 1);

  const answer = parse(protocol.receive(datagram(0, reliable(1, message('KeyChallengeMessage', Buffer.alloc(16, 7)))), FROM));
  assert.deepEqual(answer.map((entry) => entry.type), [1, 6], 'acknowledged, then accepted');
  assert.equal(answer[0].raw.readUInt16BE(6), 0x1234, 'the acknowledgement returns the sender time');
  assert.equal(answer[1].message, 'ConnectionAcceptedMessage');
  assert.equal(answer[1].sequence, 2);
  assert.match(lines.join('\n'), /signed in/);
});

test('a ping is sent back, since the client drops a silent server, and other messages are only acknowledged', () => {
  const protocol = createSignInProtocol();
  protocol.receive(datagram(0xfff, connectCommand()), FROM);
  const ping = message('PingMessage', Buffer.from('0102030405060708', 'hex'));
  const [echo, ...rest] = parse(protocol.receive(datagram(0, unsequenced(ping)), FROM));
  assert.deepEqual(echo.data, ping);
  assert.equal(rest.length, 0);
  const hello = parse(protocol.receive(datagram(0, reliable(2, message('UserHelloDataMessage', Buffer.alloc(40)))), FROM));
  assert.deepEqual(hello.map((entry) => entry.type), [1]);
});

test('a game that reconnects gets the next session, and is challenged again', () => {
  const protocol = createSignInProtocol();
  protocol.receive(datagram(0xfff, connectCommand()), FROM);
  protocol.receive(datagram(0, ackOfConnection()), FROM);
  const again = protocol.receive(datagram(0xfff, connectCommand({ sessions: [0, 0], connectId: 2 })), FROM);
  assert.equal(again.readUInt16BE(0) & 0x3000, 0x1000);
  assert.equal(parse(protocol.receive(datagram(0, ackOfConnection()), FROM))[0].message, 'KeyChallengeMessage');
});

test('garbage and strangers get no answer', () => {
  const protocol = createSignInProtocol();
  for (const packet of [Buffer.alloc(0), Buffer.from([1]), Buffer.from([0x80, 0, 1]), datagram(0, Buffer.from([0x0f, 0, 0, 0])), datagram(0xfff, connectCommand().subarray(0, 20)), datagram(0, ackOfConnection())]) {
    assert.equal(protocol.receive(packet, FROM), null);
  }
  protocol.receive(datagram(0xfff, connectCommand()), FROM);
  const cut = reliable(1, message('PingMessage'));
  cut.writeUInt16BE(500, 4);
  assert.equal(protocol.receive(datagram(0, cut), FROM), null, 'a length past the end of the datagram');
  protocol.receive(datagram(0, Buffer.from([0x84, 0xff, 0, 2, 0, 0, 0, 0])), FROM);
  assert.equal(protocol.receive(datagram(0, ackOfConnection()), FROM), null, 'after a disconnection');
});

test('the server answers on 127.0.0.1, and gives way when the port is taken', async (t) => {
  const port = await new Promise((resolve) => {
    const server = startSignInServer({ port: 0, onListening: resolve });
    t.after(() => server.close());
  });
  const client = dgram.createSocket('udp4');
  t.after(() => client.close());
  client.send(datagram(0xfff, connectCommand()), port, '127.0.0.1');
  const [reply] = await once(client, 'message');
  assert.equal(parse(reply)[0].type, 3);
  await new Promise((resolve) => startSignInServer({ port, onClose: resolve }));
});
