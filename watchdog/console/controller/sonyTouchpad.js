'use strict';

const fs = require('fs');
const path = require('path');
const { steadyNow } = require('./steady-clock.js');

/*
  The touchpad click of a DualShock 4 or DualSense on Linux. The kernel puts it on a separate
  touchpad device, and Steam Input's virtual pad drops it altogether, so it is read from the pad's
  own hidraw node: input reports only, opened read-only and non-blocking, never written to, so the
  game and Steam keep every report. Report layouts follow the kernel's hid-playstation.c.
*/

const SONY_VENDOR = '054c';
const DS4_PRODUCTS = new Set(['05c4', '09cc', '0ba0']);
const DS5_PRODUCTS = new Set(['0ce6', '0df2']);
const RESCAN_MS = 2000;
const RETRY_MS = 2000;
// A click older than this, or a node that went quiet, says nothing about now.
const STALE_MS = 250;
const MAX_READS_PER_POLL = 64;
const REPORT_BYTES = 128;

const isSonyPad = (vendor, product) => vendor === SONY_VENDOR && (DS4_PRODUCTS.has(product) || DS5_PRODUCTS.has(product));

// Bluetooth reports end with a CRC-32 over 0xA1 and the report: a torn one is ignored.
function bluetoothCrcValid(data) {
  let crc = 0xffffffff;
  const covered = data.length - 4;
  for (let i = -1; i < covered; i++) {
    crc ^= i < 0 ? 0xa1 : data[i];
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return ((crc ^ 0xffffffff) >>> 0) === data.readUInt32LE(covered);
}

// True or false for a report that carries the click, null for any other report.
function parseClick(product, data) {
  let offset = null;
  if (DS4_PRODUCTS.has(product)) {
    if (data[0] === 0x01 && (data.length === 64 || data.length === 10)) offset = 7;
    else if (data[0] === 0x11 && data.length === 78) offset = 9;
  } else if (DS5_PRODUCTS.has(product)) {
    if (data[0] === 0x01 && data.length === 64) offset = 10;
    else if (data[0] === 0x31 && data.length === 78) offset = 11;
  }
  if (offset === null) return null;
  if (data.length === 78 && !bluetoothCrcValid(data)) return null;
  return (data[offset] & 0x02) !== 0;
}

function hidIdentity(uevent) {
  const match = /^HID_ID=[0-9a-f]+:([0-9a-f]+):([0-9a-f]+)$/im.exec(uevent);
  return match ? { vendor: match[1].toLowerCase().slice(-4), product: match[2].toLowerCase().slice(-4) } : null;
}

/*
  One reader for every pad. snapshot({ hidParent, product }) answers whether that pad's touchpad is
  pressed now, or null when it cannot tell (no hidraw node, no permission, nothing recent).
*/
function createTouchpadReader({ io = fs, sysHidraw = '/sys/class/hidraw', devDir = '/dev', now = steadyNow, logger = { info() {}, warn() {} } } = {}) {
  let nextScan = 0;
  let nodes = [];
  const opened = new Map();
  const retryAt = new Map();
  const reported = new Set();

  function close(key) {
    const state = opened.get(key);
    if (state) {
      try {
        io.closeSync(state.fd);
      } catch {}
    }
    opened.delete(key);
  }

  function scan() {
    nextScan = now() + RESCAN_MS;
    const found = [];
    let names = [];
    try {
      names = io.readdirSync(sysHidraw).filter((name) => /^hidraw\d+$/.test(name));
    } catch {
      names = [];
    }
    for (const name of names) {
      try {
        const device = path.join(sysHidraw, name, 'device');
        const id = hidIdentity(io.readFileSync(path.join(device, 'uevent'), 'utf8'));
        if (id && isSonyPad(id.vendor, id.product)) found.push({ name, parent: io.realpathSync(device), product: id.product });
      } catch {}
    }
    nodes = found;
    for (const key of opened.keys()) if (!found.some((node) => node.parent === key && node.name === opened.get(key).name)) close(key);
    for (const key of retryAt.keys()) {
      if (!found.some((node) => node.parent === key)) {
        retryAt.delete(key);
        reported.delete(key);
      }
    }
  }

  function open(node) {
    const fd = io.openSync(path.join(devDir, node.name), fs.constants.O_RDONLY | fs.constants.O_NONBLOCK);
    const state = { fd, name: node.name, down: null, updated: -Infinity };
    opened.set(node.parent, state);
    reported.delete(node.parent);
    logger.info('controller:evdev:touchpad-hidraw-opened', { device: node.name, product: node.product });
    return state;
  }

  // Drains what arrived since the last poll; the last report wins, a press seen in between counts.
  function drain(state, product, time) {
    const buffer = Buffer.alloc(REPORT_BYTES);
    let pressedSince = false;
    for (let count = 0; count < MAX_READS_PER_POLL; count++) {
      let size;
      try {
        size = io.readSync(state.fd, buffer, 0, buffer.length, null);
      } catch (err) {
        if (err.code === 'EAGAIN' || err.code === 'EWOULDBLOCK') break;
        throw err;
      }
      if (!size) throw new Error('the Sony pad went away');
      const down = parseClick(product, buffer.subarray(0, size));
      if (down === null) continue;
      pressedSince = pressedSince || down;
      state.down = down;
      state.updated = time;
    }
    return pressedSince;
  }

  function snapshot({ hidParent, product } = {}) {
    if (!hidParent) return null;
    const time = now();
    if (time >= nextScan) scan();
    const matches = nodes.filter((node) => node.parent === hidParent && (!product || node.product === product));
    if (matches.length !== 1) return null;
    const node = matches[0];
    if (time < (retryAt.get(node.parent) || 0)) return null;
    try {
      const state = opened.get(node.parent) || open(node);
      const pressedSince = drain(state, node.product, time);
      if (state.down === null || time - state.updated > STALE_MS) return null;
      return state.down || pressedSince;
    } catch (err) {
      close(node.parent);
      retryAt.set(node.parent, time + RETRY_MS);
      if (!reported.has(node.parent)) {
        reported.add(node.parent);
        logger.warn('controller:evdev:touchpad-hidraw-unavailable', { device: node.name, error: err.code || err.message || String(err) });
      }
      return null;
    }
  }

  function dispose() {
    for (const key of opened.keys()) close(key);
  }

  return { snapshot, dispose };
}

module.exports = { parseClick, createTouchpadReader, isSonyPad, bluetoothCrcValid, SONY_VENDOR };
