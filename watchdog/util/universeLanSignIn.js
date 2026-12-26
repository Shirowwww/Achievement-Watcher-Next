'use strict';

/*
  The sign-in half of UniverseLAN's server, for games run under Wine or Proton. Their Galaxy dll
  records an achievement itself, but a game only sends one once signed in, and the dll signs in when a
  server on 127.0.0.1:19486 accepts it. Wine shares that address with Linux, so one socket here serves
  every prefix without starting the Windows server, which would need Wine.

  shortcut: lobbies, chat and shared files are not answered; run UniverseLANServer to play on a LAN.
  Wire format: ENet (big-endian) carrying cereal messages, UniverseLAN's KeyChallengeMessage.hxx.
*/

const dgram = require('dgram');
const crypto = require('crypto');

const HOST = '127.0.0.1';
const PORT = 19486;
const MAX_PEERS = 64;
const PEER_IDLE_MS = 60 * 1000;

const HEADER_COMPRESSED = 0x4000;
const HEADER_SENT_TIME = 0x8000;
const SESSION_SHIFT = 12;
const NEEDS_ACK = 0x80;
const CONNECTION_CHANNEL = 0xff;
const MAX_MTU = 1392;
const COMMAND = { ACKNOWLEDGE: 1, CONNECT: 2, VERIFY_CONNECT: 3, DISCONNECT: 4, SEND_RELIABLE: 6, SEND_UNRELIABLE: 7, SEND_FRAGMENT: 8, SEND_UNSEQUENCED: 9, SEND_UNRELIABLE_FRAGMENT: 12 };
// Bytes of each ENet command, by its number, before the data it may carry.
const COMMAND_SIZE = [0, 8, 48, 44, 8, 4, 6, 8, 24, 8, 12, 16, 24];
const DATA_LENGTH_AT = {
  [COMMAND.SEND_RELIABLE]: 4,
  [COMMAND.SEND_UNRELIABLE]: 6,
  [COMMAND.SEND_FRAGMENT]: 6,
  [COMMAND.SEND_UNSEQUENCED]: 6,
  [COMMAND.SEND_UNRELIABLE_FRAGMENT]: 6,
};

// UniverseLAN numbers a message by the FNV-1a hash of its class name, seeded with the name's size in C.
function messageId(name) {
  let hash = name.length + 1;
  for (const char of Buffer.from(name)) hash = Math.imul(hash ^ char, 0x1000193);
  return hash >>> 0;
}
const KEY_CHALLENGE = messageId('KeyChallengeMessage');
const CONNECTION_ACCEPTED = messageId('ConnectionAcceptedMessage');
const PING = messageId('PingMessage');

// cereal's portable form: a byte saying little-endian, the 64-bit message id, then the fields.
function message(id, fields = Buffer.alloc(0)) {
  const head = Buffer.alloc(9);
  head[0] = 1;
  head.writeUInt32LE(id, 1);
  return Buffer.concat([head, fields]);
}
const messageIdOf = (data) => (data.length >= 9 && data[0] === 1 && data.readUInt32LE(5) === 0 ? data.readUInt32LE(1) : 0);

// The commands of one datagram: { type, needsAck, channel, sequence, raw, data }.
function readCommands(packet, start) {
  const commands = [];
  let at = start;
  while (at + 4 <= packet.length) {
    const type = packet[at] & 0x0f;
    const size = COMMAND_SIZE[type];
    if (!size || at + size > packet.length) break;
    const length = DATA_LENGTH_AT[type] ? packet.readUInt16BE(at + DATA_LENGTH_AT[type]) : 0;
    const end = at + size + length;
    if (end > packet.length) break;
    commands.push({
      type,
      needsAck: (packet[at] & NEEDS_ACK) !== 0,
      channel: packet[at + 1],
      sequence: packet.readUInt16BE(at + 2),
      raw: packet.subarray(at, at + size),
      data: packet.subarray(at + size, end),
    });
    at = end;
  }
  return commands;
}

// ENet moves to the next of its four sessions on each connect; 255 is a client's first one.
const nextSession = (session) => (session + 1) & 3;

function verifyConnect(connect, session) {
  const out = Buffer.alloc(COMMAND_SIZE[COMMAND.VERIFY_CONNECT]);
  out[0] = COMMAND.VERIFY_CONNECT | NEEDS_ACK;
  out[1] = CONNECTION_CHANNEL;
  out.writeUInt16BE(1, 2);
  out[6] = session;
  out[7] = nextSession(connect[7]);
  out.writeUInt32BE(Math.min(connect.readUInt32BE(8), MAX_MTU), 8);
  connect.copy(out, 12, 12, 20); // window size, channel count
  connect.copy(out, 28, 28, 44); // throttle settings, connect id: the client compares them with its own
  return out;
}

function acknowledge(command, sentTime) {
  const out = Buffer.alloc(COMMAND_SIZE[COMMAND.ACKNOWLEDGE]);
  out[0] = COMMAND.ACKNOWLEDGE;
  out[1] = command.channel;
  out.writeUInt16BE(command.sequence, 2);
  out.writeUInt16BE(command.sequence, 4);
  out.writeUInt16BE(sentTime, 6);
  return out;
}

function sendReliable(peer, data) {
  peer.sequence = (peer.sequence + 1) & 0xffff;
  const head = Buffer.alloc(COMMAND_SIZE[COMMAND.SEND_RELIABLE]);
  head[0] = COMMAND.SEND_RELIABLE | NEEDS_ACK;
  head.writeUInt16BE(peer.sequence, 2);
  head.writeUInt16BE(data.length, 4);
  return Buffer.concat([head, data]);
}

/*
  The protocol without the socket: receive(packet, from, now) returns the datagram to send back, or
  null. `from` names the client (its address and port).
*/
function createSignInProtocol({ log = () => {} } = {}) {
  const peers = new Map();

  function connect(command, from, now) {
    for (const [key, peer] of peers) if (now - peer.seen > PEER_IDLE_MS) peers.delete(key);
    if (!peers.has(from) && peers.size >= MAX_PEERS) return null;
    const session = nextSession(command.raw[6]);
    const peer = { id: command.raw.readUInt16BE(4), session, sequence: 0, seen: now, challenged: false, accepted: false };
    peers.set(from, peer);
    return verifyConnect(command.raw, session);
  }

  function answer(peer, command) {
    // The first acknowledgement is of the connection itself: the client is ready for messages.
    if (command.type === COMMAND.ACKNOWLEDGE && command.channel === CONNECTION_CHANNEL && !peer.challenged) {
      peer.challenged = true;
      // Any number will do: the key only keeps strangers of a LAN out, and nothing here is reachable from one.
      return sendReliable(peer, message(KEY_CHALLENGE, Buffer.concat([crypto.randomBytes(8), Buffer.alloc(8)])));
    }
    const id = messageIdOf(command.data);
    // The client drops a server silent for five seconds.
    if (id === PING) return sendReliable(peer, command.data);
    if (id === KEY_CHALLENGE && !peer.accepted) {
      peer.accepted = true;
      log('[universelan] a GOG game signed in');
      return sendReliable(peer, message(CONNECTION_ACCEPTED));
    }
    return null;
  }

  function receive(packet, from, now = Date.now()) {
    if (packet.length < 2) return null;
    const head = packet.readUInt16BE(0);
    if (head & HEADER_COMPRESSED) return null;
    const timed = (head & HEADER_SENT_TIME) !== 0;
    if (timed && packet.length < 4) return null;
    const sentTime = timed ? packet.readUInt16BE(2) : 0;
    const replies = [];
    let peer = peers.get(from);
    for (const command of readCommands(packet, timed ? 4 : 2)) {
      if (command.type === COMMAND.CONNECT) {
        replies.push(connect(command, from, now));
        peer = peers.get(from);
        continue;
      }
      if (!peer) continue;
      peer.seen = now;
      if (command.needsAck && timed) replies.push(acknowledge(command, sentTime));
      if (command.type === COMMAND.DISCONNECT) peers.delete(from);
      else replies.push(answer(peer, command));
    }
    const body = replies.filter(Boolean);
    if (!peer || body.length === 0) return null;
    const header = Buffer.alloc(4);
    header.writeUInt16BE(HEADER_SENT_TIME | (peer.session << SESSION_SHIFT) | peer.id, 0);
    header.writeUInt16BE(now & 0xffff, 2);
    return Buffer.concat([header, ...body]);
  }

  return { receive };
}

/*
  Listens until close(). `onClose` is called once when the socket ends on its own: the port is taken by
  a UniverseLANServer the user runs, which then does this work.
*/
function startSignInServer({ port = PORT, log = () => {}, onClose = () => {}, onListening = () => {} } = {}) {
  const protocol = createSignInProtocol({ log });
  const socket = dgram.createSocket('udp4');
  let open = true;
  const close = () => {
    if (!open) return false;
    open = false;
    socket.close();
    return true;
  };
  socket.on('message', (packet, from) => {
    const reply = protocol.receive(packet, `${from.address}:${from.port}`);
    if (reply) socket.send(reply, from.port, from.address);
  });
  socket.on('error', (err) => {
    log(`[universelan] sign-in server stopped: ${err.message || err}`);
    if (close()) onClose();
  });
  socket.bind({ port, address: HOST, exclusive: true }, () => {
    log(`[universelan] sign-in server listening on ${HOST}:${socket.address().port}`);
    onListening(socket.address().port);
  });
  socket.unref();
  return { close };
}

module.exports = { startSignInServer, createSignInProtocol, messageId, PORT };
