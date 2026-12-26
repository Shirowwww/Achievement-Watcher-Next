'use strict';

// Ties each screenshot and clip to its achievement as it is asked for (app/util/captureIndex.js),
// so the viewer never guesses from a file name. Never at the cost of the capture itself.

const fs = require('fs');
const debug = require('../util/log.js');
const { sharedAppModulePath } = require('../util/sharedAppModule.js');

function store() {
  const { userDataDir } = require('../util/userData.js');
  return { index: require(sharedAppModulePath('util/captureIndex.js')), userData: userDataDir() };
}

function remember(message, kind, file) {
  if (!file || !message) return;
  // The app measures the folders a moment later, for the size warning.
  if (typeof process.send === 'function' && process.connected) process.send({ captureSaved: true }, () => {});
  try {
    const { index, userData } = store();
    index.record(userData, { appid: message.appid, name: message.achievementName, kind, file });
  } catch (err) {
    debug.warn(`[souvenir] could not record ${file}: ${err.message || err}`);
  }
}

// The unlock joined a clip that was still recording, so its own file will never exist.
function relink(requested, joined) {
  if (!requested || !joined || requested === joined) return;
  try {
    const { index, userData } = store();
    index.relink(userData, requested, joined);
  } catch (err) {
    debug.warn(`[clip] could not relink ${requested}: ${err.message || err}`);
  }
}

// An antivirus scanning the clip just written refuses the rename for a moment.
const RENAME_TRIES = 10;
const RENAME_RETRY_MS = 500;
const BUSY = ['EBUSY', 'EPERM', 'EACCES'];

async function renameWithRetry(from, to, wait) {
  for (let attempt = 1; ; attempt++) {
    try {
      await fs.promises.rename(from, to);
      return;
    } catch (err) {
      if (!BUSY.includes(err.code) || attempt >= RENAME_TRIES) throw err;
      await wait(RENAME_RETRY_MS);
    }
  }
}

/*
  A finished clip that other unlocks joined is renamed after all of them, and every unlock linked to
  it follows. Only called once the recorder reported the file written; resolves to its final name.
*/
async function renameJoined(file, others, { wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms)) } = {}) {
  if (!file || !others || !others.length) return file;
  try {
    const { joinedClipPath } = require(sharedAppModulePath('util/captureIndex.js'));
    const target = joinedClipPath(file, others);
    await renameWithRetry(file, target, wait);
    debug.log(`[clip] clip holding ${others.length + 1} unlocks named ${target}`);
    relink(file, target);
    return target;
  } catch (err) {
    debug.warn(`[clip] kept the name ${file}: ${err.message || err}`);
    return file;
  }
}

module.exports = { remember, relink, renameJoined };
