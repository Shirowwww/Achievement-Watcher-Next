'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const { parseClick, createTouchpadReader, bluetoothCrcValid } = require('../console/controller/sonyTouchpad.js');
const evdev = require('../console/controller/evdev-controller-backend.js');

// A Bluetooth report with its CRC-32 over 0xA1 and the 74 bytes before it, as the pad sends it.
function withCrc(data) {
  let crc = 0xffffffff;
  for (const byte of [0xa1, ...data.subarray(0, 74)]) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  data.writeUInt32LE((crc ^ 0xffffffff) >>> 0, 74);
  return data;
}

function report(id, length, offset, pressed) {
  const data = Buffer.alloc(length);
  data[0] = id;
  if (pressed) data[offset] = 0x02;
  return length === 78 ? withCrc(data) : data;
}

test('the click bit is read where hid-playstation reads it, USB and Bluetooth', () => {
  assert.equal(parseClick('09cc', report(0x01, 64, 7, true)), true, 'DS4 USB');
  assert.equal(parseClick('09cc', report(0x01, 64, 7, false)), false);
  assert.equal(parseClick('05c4', report(0x11, 78, 9, true)), true, 'DS4 Bluetooth');
  assert.equal(parseClick('0ce6', report(0x01, 64, 10, true)), true, 'DualSense USB');
  assert.equal(parseClick('0df2', report(0x31, 78, 11, true)), true, 'DualSense Edge Bluetooth');
  assert.equal(parseClick('0ce6', report(0x02, 64, 10, true)), null, 'another report');
  assert.equal(parseClick('1234', report(0x01, 64, 7, true)), null, 'another pad');
});

test('a Bluetooth report with a broken CRC is ignored', () => {
  const data = report(0x31, 78, 11, true);
  assert.equal(bluetoothCrcValid(data), true);
  data[20] ^= 0xff;
  assert.equal(parseClick('0ce6', data), null);
});

// hidraw as the reader sees it: a sysfs folder per node and a queue of reports per open node.
function fakeHid({ nodes, queues, refuse = false }) {
  const opened = [];
  const io = {
    readdirSync: () => Object.keys(nodes),
    readFileSync: (file) => {
      const name = file.split(/[\\/]/).at(-3);
      return `HID_ID=0003:0000054C:0000${nodes[name].product.toUpperCase()}\n`;
    },
    realpathSync: (file) => `/sys/devices/hid/${nodes[file.split(/[\\/]/).at(-2)].parent}`,
    openSync: (file, flags) => {
      if (refuse) throw Object.assign(new Error('EACCES'), { code: 'EACCES' });
      opened.push({ file, flags });
      return file.split(/[\\/]/).at(-1);
    },
    readSync: (fd, buffer) => {
      const next = queues[fd].shift();
      if (!next) throw Object.assign(new Error('EAGAIN'), { code: 'EAGAIN' });
      next.copy(buffer);
      return next.length;
    },
    closeSync: () => {},
  };
  return { io, opened };
}

test("the reader opens the pad's hidraw node read-only and answers with the latest click", () => {
  const queues = { hidraw3: [report(0x01, 64, 10, false), report(0x01, 64, 10, true)] };
  const { io, opened } = fakeHid({ nodes: { hidraw3: { product: '0ce6', parent: 'pad-a' } }, queues });
  let clock = 1000;
  const reader = createTouchpadReader({ io, now: () => clock });
  const pad = { hidParent: '/sys/devices/hid/pad-a', product: '0ce6' };
  assert.equal(reader.snapshot(pad), true);
  assert.equal(opened.length, 1);
  assert.equal(opened[0].flags & fs.constants.O_WRONLY, 0, 'never opened for writing');
  queues.hidraw3.push(report(0x01, 64, 10, false));
  clock += 16;
  assert.equal(reader.snapshot(pad), false);
  clock += 1000;
  assert.equal(reader.snapshot(pad), null, 'a node gone quiet says nothing');
  assert.equal(reader.snapshot({ hidParent: '/sys/devices/hid/other' }), null);
});

test('a press and release between two polls still counts once', () => {
  const queues = { hidraw3: [report(0x01, 64, 7, true), report(0x01, 64, 7, false)] };
  const { io } = fakeHid({ nodes: { hidraw3: { product: '09cc', parent: 'pad-a' } }, queues });
  const reader = createTouchpadReader({ io, now: () => 1000 });
  assert.equal(reader.snapshot({ hidParent: '/sys/devices/hid/pad-a', product: '09cc' }), true);
});

test('a node the user may not read is reported once and retried later', () => {
  const { io } = fakeHid({ nodes: { hidraw3: { product: '09cc', parent: 'pad-a' } }, queues: {}, refuse: true });
  const warnings = [];
  let clock = 1000;
  const reader = createTouchpadReader({ io, now: () => clock, logger: { info() {}, warn: (event) => warnings.push(event) } });
  const pad = { hidParent: '/sys/devices/hid/pad-a', product: '09cc' };
  assert.equal(reader.snapshot(pad), null);
  clock += 3000;
  assert.equal(reader.snapshot(pad), null);
  assert.deepEqual(warnings, ['controller:evdev:touchpad-hidraw-unavailable']);
});

test("behind Steam Input the one virtual pad gets the one physical Sony pad's touchpad", (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-touchpad-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const sys = path.join(root, 'sys');
  const dev = path.join(root, 'dev');
  fs.mkdirSync(dev);
  const pad = (name, vendor, product) => {
    const device = path.join(sys, name, 'device');
    fs.mkdirSync(path.join(device, 'capabilities'), { recursive: true });
    fs.mkdirSync(path.join(device, 'id'));
    fs.mkdirSync(path.join(device, 'device'));
    fs.writeFileSync(path.join(device, 'capabilities', 'key'), '7cdb000000000000 0 0 0 0\n');
    fs.writeFileSync(path.join(device, 'capabilities', 'abs'), '0\n');
    fs.writeFileSync(path.join(device, 'id', 'vendor'), `${vendor}\n`);
    fs.writeFileSync(path.join(device, 'id', 'product'), `${product}\n`);
    fs.writeFileSync(path.join(dev, name), '');
  };
  pad('event7', '054c', '0ce6');
  pad('event9', '28de', '11ff');
  const asked = [];
  const touchpadReader = { snapshot: (source) => (asked.push(source.name), true), dispose() {} };
  const TOUCHPAD_CLICK = 0x10000;
  const backend = evdev.createEvdevPollingBackend(
    { info() {}, warn() {} },
    { buttonMasks: { A: 0x1000, B: 0x2000, X: 0x4000, Y: 0x8000, TOUCHPAD_CLICK }, guideMask: 1, sysInput: sys, devInput: dev, ioctl: () => 0, touchpadReader }
  );
  try {
    const states = backend.poll();
    assert.deepEqual(states.map((state) => state.deviceKey), ['evdev:event9'], 'only the virtual pad is read');
    assert.equal(states[0].touchpad, true);
    assert.equal(states[0].buttons & TOUCHPAD_CLICK, TOUCHPAD_CLICK);
    assert.deepEqual(asked, ['event7']);
  } finally {
    backend.shutdown();
  }
});
