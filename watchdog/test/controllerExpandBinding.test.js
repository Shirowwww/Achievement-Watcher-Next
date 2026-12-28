'use strict';

// Pause and enlarge on a controller, with Windows' input libraries and the pad replaced by fakes.

const test = require('node:test');
const assert = require('node:assert/strict');

const WINDOWS_ONLY = { skip: process.platform !== 'win32' };
const GUIDE = 1;
const GUIDE_CALLBACK_METHOD = 10;
const POINTER_BYTES = 8;

const SET_FOCUS_POLICY_METHOD = 21;

const pad = { buttons: 0, sony: null };
const gameInput = { missing: false, focusPolicy: true };
const hubs = { created: 0, closed: 0 };
let guideCallback = null;

// A COM object as the manager walks it: pointer -> method table -> method number -> function.
const comMethods = {
  [GUIDE_CALLBACK_METHOD]: (self, device, filter, context, callback, token) => {
    guideCallback = callback;
    token[0] = 1n;
    return 0;
  },
  [SET_FOCUS_POLICY_METHOD]: () => {
    if (!gameInput.focusPolicy) throw new Error('no such method');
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
  load: (dll) => ({
    func: (signature) => {
      if (signature.includes('XInputGetState')) {
        return (index, state) => {
          if (index !== 0) return 1167;
          Object.assign(state, { dwPacketNumber: 1, Gamepad: { wButtons: pad.buttons } });
          return 0;
        };
      }
      if (signature.includes('GameInputCreate') && !(gameInput.missing && dll.startsWith('GameInput'))) {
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
  createRawHidControllerHub: () => {
    hubs.created += 1;
    return { available: false, poll: () => pad.sony, setActive() {}, shutdown: () => (hubs.closed += 1) };
  },
});
const MANAGER = '../console/controller/controller-input-manager.js';
const { createControllerInputManager, XINPUT_BUTTONS } = require(MANAGER);

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function pressAndCollect({ toggle, expand, window, backend = 'xinput', create = createControllerInputManager }, press) {
  pad.buttons = 0;
  pad.sony = null;
  guideCallback = null;
  const actions = [];
  const manager = create({
    getPreferredBackend: () => backend,
    getOverlayToggleBinding: () => toggle,
    getNotificationExpandBinding: () => expand,
    getWindowBinding: () => window || [],
    onAction: (type) => actions.push(type),
    armedPollIntervalMs: 16,
    hiddenOverlayPollIntervalMs: 16,
    idlePollIntervalMs: 16,
  });
  manager.setEnabled(true);
  try {
    await pause(80);
    await press();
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

test('the window combo is read while the overlay waits for the Guide button alone', WINDOWS_ONLY, async () => {
  const actions = await pressAndCollect({ toggle: ['GUIDE'], expand: [], window: ['BACK', 'Y'] }, () => {
    pad.buttons = XINPUT_BUTTONS.BACK | XINPUT_BUTTONS.Y;
  });
  assert.deepEqual(actions, ['window.toggle']);
});

test('the Guide button alone still opens the overlay once with a popup combo set', WINDOWS_ONLY, async () => {
  const actions = await pressAndCollect({ toggle: ['GUIDE'], expand: ['BACK', 'B'] }, () => {
    guideCallback(1n, null, { address: 7 }, 1n, GUIDE, 0);
  });
  assert.deepEqual(actions, ['overlay.toggle']);
});

test('an idle PlayStation pad beside an Xbox one leaves the Xbox buttons alone', WINDOWS_ONLY, async () => {
  const actions = await pressAndCollect({ toggle: ['BACK', 'START'], expand: ['BACK', 'B'] }, () => {
    pad.sony = { profileId: 'sony-ds5', deviceKey: 'hid:ds5', buttons: [] };
    pad.buttons = XINPUT_BUTTONS.BACK | XINPUT_BUTTONS.B;
  });
  assert.deepEqual(actions, ['notification.expand']);
});

test('a PlayStation pad pressed beside an idle Xbox one is still read', WINDOWS_ONLY, async () => {
  const actions = await pressAndCollect({ toggle: ['BACK', 'START'], expand: ['BACK', 'B'] }, () => {
    pad.sony = { profileId: 'sony-ds5', deviceKey: 'hid:ds5', buttons: ['BACK', 'B'] };
  });
  assert.deepEqual(actions, ['notification.expand']);
});

// GameInput is asked for again by a fresh copy of the module: the shared one keeps what it loaded.
function freshManager() {
  const id = require.resolve(MANAGER);
  const shared = require.cache[id];
  delete require.cache[id];
  try {
    return require(MANAGER).createControllerInputManager;
  } finally {
    require.cache[id] = shared;
  }
}

test('without GameInput on the PC, the automatic choice reads pads through XInput', WINDOWS_ONLY, async (t) => {
  gameInput.missing = true;
  t.after(() => (gameInput.missing = false));
  const actions = await pressAndCollect({ toggle: ['BACK', 'START'], expand: ['BACK', 'B'], backend: 'auto', create: freshManager() }, () => {
    pad.buttons = XINPUT_BUTTONS.BACK | XINPUT_BUTTONS.B;
  });
  assert.deepEqual(actions, ['notification.expand']);
});

test('a GameInput given up for XInput is closed', WINDOWS_ONLY, async (t) => {
  gameInput.focusPolicy = false;
  Object.assign(hubs, { created: 0, closed: 0 });
  t.after(() => (gameInput.focusPolicy = true));
  const actions = await pressAndCollect({ toggle: ['GUIDE', 'START'], expand: ['BACK', 'B'], backend: 'auto', create: freshManager() }, () => {
    pad.buttons = XINPUT_BUTTONS.BACK | XINPUT_BUTTONS.B;
  });
  assert.deepEqual(actions, ['notification.expand']);
  assert.equal(hubs.closed, hubs.created);
});

test('a PC clock set back does not silence the controller shortcuts', WINDOWS_ONLY, async (t) => {
  const actions = await pressAndCollect({ toggle: ['BACK', 'START'], expand: ['BACK', 'B'] }, async () => {
    pad.buttons = XINPUT_BUTTONS.BACK | XINPUT_BUTTONS.START;
    await pause(150);
    pad.buttons = 0;
    const real = Date.now;
    t.mock.method(Date, 'now', () => real() - 3600 * 1000);
    await pause(700);
    pad.buttons = XINPUT_BUTTONS.BACK | XINPUT_BUTTONS.START;
  });
  assert.deepEqual(actions, ['overlay.toggle', 'overlay.toggle']);
});
