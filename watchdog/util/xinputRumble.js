'use strict';

const FORCE = [50, 25]; // low and high frequency motor, in percent
const DURATION_MS = 2500;
// Often enough to win over a game that sets its own vibration; sent without a pause, the orders
// flood the Xbox wireless adapter.
const REPEAT_MS = 100;
const SLOTS = [0, 1, 2, 3];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Vibrates every connected XInput pad for `durationMs`, then stops their motors: the slot number
 * does not say which one is in the player's hands. Rejects once no pad answers.
 * @param {{ setState: Function }} xinput the xinput-ffi module
 */
async function rumble(xinput, { durationMs = DURATION_MS, repeatMs = REPEAT_MS, wait = sleep } = {}) {
  const order = (slots, [low, high]) =>
    Promise.allSettled(slots.map(async (dwUserIndex) => xinput.setState(low, high, { dwUserIndex, usePercent: true })));
  const started = new Set();
  let slots = SLOTS;
  try {
    for (let elapsed = 0; elapsed < durationMs; elapsed += repeatMs) {
      const answers = await order(slots, FORCE);
      // An empty slot is asked once: XInput looks for a new device each time.
      slots = slots.filter((_, i) => answers[i].status === 'fulfilled');
      if (!slots.length) throw answers[0].reason;
      for (const slot of slots) started.add(slot);
      await wait(Math.min(repeatMs, durationMs - elapsed));
    }
  } finally {
    await order([...started], [0, 0]);
  }
}

module.exports = { rumble, DURATION_MS, REPEAT_MS };
