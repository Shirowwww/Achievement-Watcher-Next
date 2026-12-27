'use strict';

const FORCE = [50, 25]; // low and high frequency motor, in percent
const DURATION_MS = 2500;
// Often enough to win over a game that sets its own vibration; sent without a pause, the orders
// flood the Xbox wireless adapter.
const REPEAT_MS = 100;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Vibrates the first XInput pad for `durationMs`, then stops its motors.
 * @param {{ setState: Function }} xinput the xinput-ffi module
 */
async function rumble(xinput, { durationMs = DURATION_MS, repeatMs = REPEAT_MS, wait = sleep } = {}) {
  const pad = { dwUserIndex: 0, usePercent: true };
  try {
    for (let elapsed = 0; elapsed < durationMs; elapsed += repeatMs) {
      await xinput.setState(...FORCE, pad);
      await wait(Math.min(repeatMs, durationMs - elapsed));
    }
  } finally {
    await xinput.setState(0, 0, pad);
  }
}

module.exports = { rumble, DURATION_MS, REPEAT_MS };
