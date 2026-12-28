'use strict';

const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const test = require('node:test');
const workerThreads = require('node:worker_threads');

// The hub takes Worker when it loads: a fake one, so no real pad is read.
const RealWorker = workerThreads.Worker;
let worker = null;
workerThreads.Worker = class extends EventEmitter {
  constructor() {
    super();
    worker = this;
  }
  postMessage() {}
  terminate() {}
};
const { createRawHidControllerHub } = require('../console/controller/raw-hid-controller-hub.js');
workerThreads.Worker = RealWorker;

test('a pad reader that stops on its own does not leave its last buttons held', () => {
  const hub = createRawHidControllerHub();
  worker.emit('message', { type: 'ready', readers: 1 });
  worker.emit('message', { type: 'snapshot', snapshot: { deviceKey: 'pad', buttons: ['A'] } });
  assert.deepEqual(hub.poll().buttons, ['A']);

  worker.emit('error', new Error('driver gone'));
  worker.emit('exit', 1);
  assert.equal(hub.poll(), null);
  assert.equal(hub.available, false);
});
