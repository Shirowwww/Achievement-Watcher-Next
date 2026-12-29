'use strict';

const { sharedAppModulePath } = require('./sharedAppModule.js');
const { vibrationOf } = require(sharedAppModulePath('util/padVibration.js'));

const DEFAULTS = vibrationOf();
// Often enough to win over a game that sets its own vibration; sent without a pause, the orders
// flood the Xbox wireless adapter.
const REPEAT_MS = 100;
const SLOTS = [0, 1, 2, 3];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// The motors hold one order: a newer vibration takes them over instead of alternating with this one.
let latest = 0;

/**
 * Vibrates every connected XInput pad for `durationMs`, then stops their motors: the slot number
 * does not say which one is in the player's hands. Rejects once no pad answers. `strength` is the
 * low frequency motor's, in percent; the high frequency one runs at half of it.
 * @param {{ setState: Function }} xinput the xinput-ffi module
 */
async function rumble(xinput, options) {
  const { strength, durationMs, repeatMs = REPEAT_MS, wait = sleep, now = () => performance.now() } = { ...DEFAULTS, ...options };
  const force = [strength, Math.round(strength / 2)];
  const turn = ++latest;
  const order = (slots, [low, high]) =>
    Promise.allSettled(slots.map(async (dwUserIndex) => xinput.setState(low, high, { dwUserIndex, usePercent: true })));
  const started = new Set();
  let slots = SLOTS;
  // Read from the clock: over Bluetooth an order can take as long as the pause between two.
  const end = now() + durationMs;
  try {
    for (let left = durationMs; left > 0 && turn === latest; left = end - now()) {
      const answers = await order(slots, force);
      // An empty slot is asked once: XInput looks for a new device each time.
      slots = slots.filter((_, i) => answers[i].status === 'fulfilled');
      if (!slots.length) throw answers[0].reason;
      for (const slot of slots) started.add(slot);
      await wait(Math.max(0, Math.min(repeatMs, end - now())));
    }
  } finally {
    if (turn === latest) await order([...started], [0, 0]);
  }
}

module.exports = { rumble, REPEAT_MS };
