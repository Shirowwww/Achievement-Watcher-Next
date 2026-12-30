'use strict';

/*
  Requiring this cuts the test process off the network: a connection to anything but this machine
  fails at once, as it does with no network, so no result depends on a store being reachable.
*/
const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');

const LOCAL = /^(127\.|localhost$|::1$)/;
const connect = net.Socket.prototype.connect;

net.Socket.prototype.connect = function (...args) {
  // net.connect() hands over its arguments already normalised, as one array.
  const first = Array.isArray(args[0]) ? args[0][0] : args[0];
  const host = first && typeof first === 'object' ? (first.path ? '' : first.host) : typeof args[1] === 'string' ? args[1] : '';
  if (!host || LOCAL.test(host)) return connect.apply(this, args);
  process.nextTick(() => this.destroy(Object.assign(new Error(`offline test: ${host}`), { code: 'ENOTFOUND' })));
  return this;
};

// Without its program (an install made with --ignore-scripts), requiring electron downloads it. No test runs
// it, so electron is told where it would be instead.
const electronDir = path.join(__dirname, '..', '..', 'app', 'node_modules', 'electron');
if (!process.env.ELECTRON_OVERRIDE_DIST_PATH && !fs.existsSync(path.join(electronDir, 'path.txt'))) {
  process.env.ELECTRON_OVERRIDE_DIST_PATH = path.join(electronDir, 'dist');
}
