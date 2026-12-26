'use strict';

/*
  Warns once when the saved screenshots and clips pass the size chosen in Settings > Captures.
  Measured only after a capture, once the captures of the moment are written, never on a timer.
*/

const fs = require('fs');
const path = require('path');
const { GIGABYTE, normalize } = require('../util/captureRules.js');

// Longer than the longest clip (60 s), whose file exists only once it ends.
const SETTLE_MS = 90000;
const STATE_FILE = 'cfg/captureStorage.json';

function createCaptureStorage({ userData, souvenir, measure, warn, log = () => {}, settleMs = SETTLE_MS }) {
  const stateFile = path.join(userData, ...STATE_FILE.split('/'));
  let timer = null;

  // The limit the user was last warned about, 0 when none: a restart must not warn again.
  function warnedAt() {
    try {
      return Number(JSON.parse(fs.readFileSync(stateFile, 'utf8')).warnedAt) || 0;
    } catch {
      return 0;
    }
  }

  function remember(limit) {
    try {
      fs.mkdirSync(path.dirname(stateFile), { recursive: true });
      fs.writeFileSync(stateFile, JSON.stringify({ warnedAt: limit }), 'utf8');
    } catch (err) {
      log(`[souvenir] could not save the storage warning: ${err.message || err}`);
    }
  }

  async function check() {
    const limit = normalize(souvenir()).sizeWarnGb;
    if (!limit) return false;
    const gigabytes = (await measure()) / GIGABYTE;
    const warned = warnedAt();
    if (gigabytes < limit) {
      if (warned) remember(0);
      return false;
    }
    if (warned === limit || !(await warn(gigabytes))) return false;
    remember(limit);
    return true;
  }

  // A burst of unlocks is measured once, after its last one.
  function noteCapture() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      check().catch((err) => log(`[souvenir] could not measure the captures: ${err.message || err}`));
    }, settleMs);
    if (typeof timer.unref === 'function') timer.unref();
  }

  return { check, noteCapture };
}

module.exports = { createCaptureStorage, STATE_FILE };
