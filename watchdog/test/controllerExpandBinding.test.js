'use strict';

// Pause and enlarge on a controller, with Windows' input libraries and the pad replaced by fakes.

const test = require('node:test');
const assert = require('node:assert/strict');

const WINDOWS_ONLY = { skip: process.platform !== 'win32' };
const GUIDE = 1;
const GUIDE_CALLBACK_METHOD = 10;
const POINTER_BYTES = 8;

const pad = { buttons: 0 };
let guideCallback = null;

// A COM object as the manager walks it: pointer -> method table -> method number -> function.
const comMethods = {
  [GUIDE_CALLBACK_METHOD]: (self, device, filter, context, callback, token) => {
    guideCallback = callback;
    token[0] = 1n;
    return 0;
  },
};
const fakeKoffi = {
  struct: () => ({}),
  array: () => ({}),
  proto: () => ({}),
  pointer: () => ({}),
  register: (callback) => callback,
  unregister: () => {},
  address: (pointer) => pointer.address,
  decode: (pointer, second) => {
    if (typeof second === 'number') return { address: 100 + second / POINTER_BYTES };
    if (second === 'void *') return { address: 2 };
    return comMethods[pointer.address - 100] || (() => 0);
  },
  load: () => ({
    func: (signature) => {
      if (signature.includes('XInputGetState')) {
        return (index, state) => {
          if (index !== 0) return 1167;
          Object.assign(state, { dwPacketNumber: 1, Gamepad: { wButtons: pad.buttons } });
          return 0;
        };
      }
      if (signature.includes('GameInputCreate')) {
        return (out) => {
          out[0] = { address: 1 };
          return 0;
        };
      }
      throw new Error('not exported');
    },
  }),
};
const stub = (id, exports) => (require.cache[require.resolve(id)] = { id, loaded: true, exports });
stub('koffi', fakeKoffi);
stub('../console/controller/raw-hid-controller-hub.js', {
  createRawHidControllerHub: () => ({ available: false, poll: () => null, setActive() {}, shutdown() {} }),
});
const { createControllerInputManager, XINPUT_BUTTONS } = require('../console/controller/controller-input-manager.js');

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function pressAndCollect({ toggle, expand }, press) {
  pad.buttons = 0;
  guideCallback = null;
  const actions = [];
  const manager = createControllerInputManager({
    getPreferredBackend: () => 'xinput',
    getOverlayToggleBinding: () => toggle,
    getNotificationExpandBinding: () => expand,
    onAction: (type) => actions.push(type),
    armedPollIntervalMs: 16,
    hiddenOverlayPollIntervalMs: 16,
    idlePollIntervalMs: 16,
  });
  manager.setEnabled(true);
  try {
    await pause(80);
    press();
    await pause(200);
  } finally {
    manager.shutdown();
  }
  return actions;
}

test('a popup combo with the Guide button is read when no overlay shortcut uses Guide', WINDOWS_ONLY, async () => {
  const actions = await pressAndCollect({ toggle: ['BACK', 'START', 'LEFT_SHOULDER'], expand: ['GUIDE', 'B'] }, () => {
    pad.buttons = XINPUT_BUTTONS.B;
    if (guideCallback) guideCallback(1n, null, { address: 7 }, 1n, GUIDE, 0);
  });
  assert.deepEqual(actions, ['notification.expand']);
});

test('a popup combo is read while the overlay waits for the Guide button alone', WINDOWS_ONLY, async () => {
  const actions = await pressAndCollect({ toggle: ['GUIDE'], expand: ['BACK', 'B'] }, () => {
    pad.buttons = XINPUT_BUTTONS.BACK | XINPUT_BUTTONS.B;
  });
  assert.deepEqual(actions, ['notification.expand']);
});

test('the Guide button alone still opens the overlay once with a popup combo set', WINDOWS_ONLY, async () => {
  const actions = await pressAndCollect({ toggle: ['GUIDE'], expand: ['BACK', 'B'] }, () => {
    guideCallback(1n, null, { address: 7 }, 1n, GUIDE, 0);
  });
  assert.deepEqual(actions, ['overlay.toggle']);
});
