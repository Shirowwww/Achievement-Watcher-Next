'use strict';

/*
  Requiring this cuts the test process off the network: a connection to anything but this machine
  fails at once, as it does with no network, so no result depends on a store being reachable.
*/
const net = require('node:net');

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
