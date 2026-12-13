'use strict';

const fs = require('fs');
const path = require('path');
const net = require('net');
const crypto = require('crypto');

/*
  The Decky plugin's way in (decky/main.py): a Unix socket in a private folder of the user's
  runtime directory, and bridge.json beside it with the socket and a token made for this run. Only
  this user can open the folder, and every request must carry the token, so no web page and no
  other account can reach it the way they could reach the websocket feed.
*/

const PROTOCOL = 1;
const FOLDER = 'aw-next-decky';
const DESCRIPTOR = 'bridge.json';
const SOCKET = 'bridge.sock';
const MAX_REQUEST_BYTES = 32 * 1024;
const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;
const MAX_CLIENTS = 4;
const IDLE_MS = 15000;
const TOKEN = /^[0-9a-f]{64}$/;

// Why a folder cannot hold the token, or '' when only this user can reach into it.
function privateDirProblem(stat, uid) {
  if (!stat) return 'missing';
  if (stat.isSymbolicLink()) return 'symbolic-link';
  if (!stat.isDirectory()) return 'not-a-directory';
  if (stat.uid !== uid) return 'foreign-owner';
  if (stat.mode & 0o077) return 'open-permissions';
  return '';
}

function lstatOrNull(lstat, file) {
  try {
    return lstat(file);
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw err;
  }
}

// XDG_RUNTIME_DIR, else the systemd one; never /tmp, which every account shares.
function runtimeDirOf(env, uid) {
  if (env.XDG_RUNTIME_DIR) return env.XDG_RUNTIME_DIR;
  return Number.isInteger(uid) ? `/run/user/${uid}` : '';
}

function createBridge({
  handlers,
  runtimeDir,
  uid = typeof process.getuid === 'function' ? process.getuid() : -1,
  lstat = fs.lstatSync,
  endpointFor = (folder) => path.join(folder, SOCKET),
  log = () => {},
} = {}) {
  const token = crypto.randomBytes(32).toString('hex');
  const clients = new Set();
  let server = null;
  let folder = '';
  let endpoint = '';

  const authentic = (value) => typeof value === 'string' && TOKEN.test(value) && crypto.timingSafeEqual(Buffer.from(value), Buffer.from(token));

  function preparedFolder() {
    if (!runtimeDir) throw new Error('no runtime directory (XDG_RUNTIME_DIR is not set)');
    const runtimeProblem = privateDirProblem(lstatOrNull(lstat, runtimeDir), uid);
    if (runtimeProblem) throw new Error(`the runtime directory cannot be trusted (${runtimeProblem})`);
    const target = path.join(runtimeDir, FOLDER);
    if (!lstatOrNull(lstat, target)) {
      fs.mkdirSync(target, { mode: 0o700 });
      fs.chmodSync(target, 0o700);
    }
    const problem = privateDirProblem(lstatOrNull(lstat, target), uid);
    if (problem) throw new Error(`${target} cannot be trusted (${problem})`);
    return target;
  }

  async function answer(socket, line) {
    let request;
    try {
      request = JSON.parse(line);
    } catch {
      socket.destroy();
      return;
    }
    // A caller without the token learns nothing, not even that the protocol differs.
    if (!request || typeof request !== 'object' || Array.isArray(request) || !authentic(request.token)) {
      log('[decky] refused a request without the right token');
      socket.destroy();
      return;
    }
    let reply;
    try {
      if (request.protocol !== PROTOCOL) throw new Error(`protocol-mismatch:${PROTOCOL}`);
      if (request.params != null && (typeof request.params !== 'object' || Array.isArray(request.params))) throw new Error('invalid-parameters');
      const handler = Object.prototype.hasOwnProperty.call(handlers, request.method) ? handlers[request.method] : null;
      if (typeof handler !== 'function') throw new Error('unsupported-command');
      reply = JSON.stringify({ ok: true, protocol: PROTOCOL, result: await handler(request.params || {}) });
      if (Buffer.byteLength(reply) > MAX_RESPONSE_BYTES) throw new Error('response-too-large');
    } catch (err) {
      log(`[decky] ${request.method}: ${err.message || err}`);
      reply = JSON.stringify({ ok: false, protocol: PROTOCOL, error: String(err.message || err).slice(0, 300) });
    }
    if (!socket.destroyed) socket.end(reply + '\n');
  }

  // One newline-terminated request per connection, then the answer and the end.
  function accept(socket) {
    if (clients.size >= MAX_CLIENTS) {
      socket.destroy();
      return;
    }
    clients.add(socket);
    socket.setTimeout(IDLE_MS, () => socket.destroy());
    socket.once('close', () => clients.delete(socket));
    socket.on('error', () => {});
    let buffer = Buffer.alloc(0);
    let busy = false;
    socket.on('data', (chunk) => {
      if (busy || buffer.length + chunk.length > MAX_REQUEST_BYTES) {
        socket.destroy();
        return;
      }
      buffer = Buffer.concat([buffer, chunk]);
      const end = buffer.indexOf(10);
      if (end < 0) return;
      if (end !== buffer.length - 1) {
        socket.destroy();
        return;
      }
      busy = true;
      answer(socket, buffer.subarray(0, end).toString('utf8')).catch(() => socket.destroy());
    });
  }

  function writeDescriptor() {
    const file = path.join(folder, DESCRIPTOR);
    const temporary = `${file}.${process.pid}.tmp`;
    try {
      fs.unlinkSync(temporary);
    } catch {}
    // Created 0600 and renamed over the old one, so the token is never readable by anyone else.
    fs.writeFileSync(temporary, JSON.stringify({ protocol: PROTOCOL, pid: process.pid, socket: endpoint, token }), { mode: 0o600, flag: 'wx' });
    fs.chmodSync(temporary, 0o600);
    fs.renameSync(temporary, file);
  }

  async function start() {
    if (server) return;
    folder = preparedFolder();
    endpoint = endpointFor(folder);
    const previous = lstatOrNull(lstat, endpoint);
    if (previous && previous.isSocket()) fs.unlinkSync(endpoint);
    server = net.createServer(accept);
    try {
      await new Promise((resolve, reject) => {
        server.once('error', reject);
        server.listen(endpoint, resolve);
      });
      server.on('error', (err) => log(`[decky] bridge error: ${err.message || err}`));
      if (!endpoint.startsWith('\\\\')) fs.chmodSync(endpoint, 0o600);
      writeDescriptor();
      log(`[decky] bridge listening (protocol ${PROTOCOL})`);
    } catch (err) {
      stop();
      throw err;
    }
  }

  // Synchronous on purpose: it also runs from process 'exit', where nothing asynchronous finishes.
  function stop() {
    for (const client of clients) client.destroy();
    clients.clear();
    if (server) {
      try {
        server.close();
      } catch {}
    }
    server = null;
    if (!folder) return;
    const file = path.join(folder, DESCRIPTOR);
    try {
      if (JSON.parse(fs.readFileSync(file, 'utf8')).token === token) fs.unlinkSync(file);
    } catch {}
    if (!endpoint.startsWith('\\\\')) {
      try {
        fs.unlinkSync(endpoint);
      } catch {}
    }
    folder = '';
    endpoint = '';
  }

  return { start, stop, descriptorFile: () => (folder ? path.join(folder, DESCRIPTOR) : '') };
}

module.exports = { createBridge, privateDirProblem, runtimeDirOf, PROTOCOL, FOLDER, DESCRIPTOR, SOCKET };
