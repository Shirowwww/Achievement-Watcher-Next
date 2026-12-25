'use strict';

/*
  Settings > Notification > PlayStation trophy pictures: an unlock of a game tied to its PlayStation
  list shows the trophy's picture when that one is a cut-out, without the square Steam's pictures
  have. Any other trophy, a slow network or a picture that cannot be read keeps the usual icon.
*/

const fs = require('fs');
const path = require('path');
const debug = require('./log.js');
const { userDataDir } = require('./userData.js');
const { sharedAppModulePath } = require('./sharedAppModule.js');
const psnTrophyLink = require(sharedAppModulePath('parser/psnTrophyLinkRead.js'));
const { isCutoutPng } = require(sharedAppModulePath('util/pngCutout.js'));
const { isImageBuffer, usableCachedImage } = require(sharedAppModulePath('util/imageSniff.js'));
const { iconCacheDir } = require(sharedAppModulePath('util/dataLayout.js'));

// The popup waits for the picture, so not for long.
const DOWNLOAD_TIMEOUT_MS = 2500;
const MAX_PICTURE_BYTES = 4 * 1024 * 1024;

let enabled = false;
function setEnabled(value) {
  enabled = value === true;
}

function cacheFile(appid, url) {
  const name = path.posix.basename(new URL(url).pathname).replace(/[^\w.-]/g, '_');
  return path.join(iconCacheDir(userDataDir(), psnTrophyLink.safeKey(appid)), `psn-${name}`);
}

async function download(url, file, fetchImpl) {
  const res = await fetchImpl(url, { signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const picture = Buffer.from(await res.arrayBuffer());
  if (picture.length > MAX_PICTURE_BYTES || !isImageBuffer(picture)) throw new Error('not a picture');
  await fs.promises.mkdir(path.dirname(file), { recursive: true });
  await fs.promises.writeFile(file, picture);
  return picture;
}

// The local file of the cut-out trophy picture of an achievement, or '' to keep the usual icon.
async function trophyPictureOf(appid, achievementName, fetchImpl = fetch) {
  const link = psnTrophyLink.readLink(appid);
  const trophy = link && link.trophies[achievementName];
  const url = String((trophy && trophy.icon) || '');
  if (!url.startsWith('https://')) return '';
  try {
    const file = cacheFile(appid, url);
    const picture = usableCachedImage(file) ? await fs.promises.readFile(file) : await download(url, file, fetchImpl);
    return isCutoutPng(picture) ? file : '';
  } catch (err) {
    debug.log(`[artwork] ${appid}: trophy picture not used: ${err.message || err}`);
    return '';
  }
}

// Unlocks only: a progress popup keeps the locked picture, a playtime one has no achievement.
async function applyTrophyPicture(message, fetchImpl) {
  if (!enabled || message.progress || !message.appid || !message.achievementName) return;
  const picture = await trophyPictureOf(message.appid, message.achievementName, fetchImpl);
  if (picture) message.icon = picture;
}

module.exports = { setEnabled, trophyPictureOf, applyTrophyPicture };
