'use strict';

/*
  The pictures of an overlay popup. The popup is never held back for them beyond a short wait, never
  paints one that is not a file on disk (a failed download answers with its own URL, which a preset
  draws as an empty box), and takes a late achievement icon or game artwork once it arrives.
*/

const fs = require('fs');
const path = require('path');
const { fileURLToPath, pathToFileURL } = require('url');

// Long enough for a cached or fast download, short enough that the popup does not feel late.
const FAST_WAIT_MS = 800;
// A picture arriving after the popup is up is still put in while the popup can be on screen.
const LATE_WAIT_MS = 15000;
// What the swap script waits for the preset to have drawn the placeholder it replaces.
const SWAP_ATTEMPTS = 20;
const SWAP_STEP_MS = 100;

// AW's plain trophy: the last picture before an empty box.
const TROPHY_ICON = path.join(__dirname, '..', 'resources', 'img', 'achievement.svg');

// The file a path or file URL names when it exists; '' for a remote URL, a hash or a deleted file.
function localFile(candidate) {
  let value = String(candidate || '');
  if (!value || /^https?:\/\//i.test(value)) return '';
  try {
    if (/^file:/i.test(value)) value = fileURLToPath(value);
    return fs.existsSync(value) ? value : '';
  } catch {
    return '';
  }
}

async function fetchLocal(fetchIcon, url, appid) {
  if (!url) return '';
  try {
    return localFile(await fetchIcon(String(url), appid));
  } catch {
    return '';
  }
}

const delay = (ms, value) => new Promise((resolve) => setTimeout(() => resolve(value), ms));

// The game's wide art (util/wideArtwork.js): the first source that ends as a file on disk, or ''.
async function fetchWide(sources, fetchIcon) {
  for (const source of sources) {
    try {
      const found = typeof source === 'function' ? await source() : source;
      const file = found ? localFile(found.url) || (await fetchLocal(fetchIcon, found.url, found.appid)) : '';
      if (file) return file;
    } catch {
      /* a source that failed is a source with nothing */
    }
  }
  return '';
}

/*
  Fetches the three pictures together and answers after `fastWaitMs` at the latest. A picture that
  has not come by then is left out; the achievement icon and the game's artwork also come back as
  `lateIcon` and `lateImage` ({ promise, value }) so they can be put in later. `wide` lists the sources
  of the wide art for a preset that wants it; `image`, the banner, then stands in for a game without.
*/
async function loadPictures({ icon, gameIcon, image, wide = null }, appid, { fetchIcon, fastWaitMs = FAST_WAIT_MS, lateWaitMs = LATE_WAIT_MS }) {
  const done = {};
  const track = (key, url, job = fetchLocal(fetchIcon, url, appid)) => {
    job.then((file) => {
      done[key] = file;
    });
    return job;
  };
  const jobs = { icon: track('icon', icon), gameIcon: track('gameIcon', gameIcon), image: track('image', image, wide ? fetchWide([...wide, { url: image, appid }], fetchIcon) : undefined) };

  let timer;
  await Promise.race([Promise.all(Object.values(jobs)), new Promise((resolve) => (timer = setTimeout(resolve, fastWaitMs)))]);
  clearTimeout(timer);

  const late = (key, url) => {
    if (!url || done[key] !== undefined) return null;
    const pending = { value: '', promise: null };
    pending.promise = Promise.race([jobs[key], delay(lateWaitMs, '')]).then((file) => (pending.value = file));
    return pending;
  };
  return {
    iconPath: done.icon || '',
    gameIconPath: done.gameIcon || '',
    imagePath: done.image || '',
    lateIcon: late('icon', icon),
    lateImage: late('image', image || (wide && wide.length)),
  };
}

// Answers come back in the order the popups were raised: a cached picture must not put the platinum
// before the achievement that earned it. The downloads run together, so nobody waits any longer.
let lastAnswer = Promise.resolve();
function loadArtwork(pictures, appid, options) {
  const own = loadPictures(pictures, appid, options);
  const answer = lastAnswer.then(() => own);
  lastAnswer = answer.catch(() => {});
  return answer;
}

// The icon a card paints: its own when it is a real file, else the game's, else the trophy.
function withIconFallback(data) {
  const payload = data || {};
  if (localFile(payload.iconPath || payload.icon)) return payload;
  const stand = localFile(payload.gameIconPath || payload.gameIcon) || localFile(TROPHY_ICON);
  return stand ? { ...payload, iconPath: stand, icon: stand } : payload;
}

// A popup that waited in the queue meets pictures that have arrived since: no swap needed on screen.
function withArrivedPictures(data) {
  if (!data) return data;
  const arrived = { ...data };
  if (data.lateIcon && data.lateIcon.value) {
    const icon = data.lateIcon.value;
    Object.assign(arrived, { iconPath: icon, icon, achievementIconPath: icon, lateIcon: undefined });
  }
  if (data.lateImage && data.lateImage.value) Object.assign(arrived, { imagePath: data.lateImage.value, lateImage: undefined });
  return arrived;
}

/*
  Runs inside the popup page (serialised below), so it closes over nothing. Pictures are matched by
  file name, since each preset spells the URL its own way, in an <img> or as a background.
*/
function swapScript(fromName, toUrl, attempts, stepMs) {
  const leaf = (value) => {
    try {
      return decodeURIComponent(String(value)).replace(/\\/g, '/').split('/').pop().split('?')[0];
    } catch {
      return '';
    }
  };
  const swapOnce = () => {
    let count = 0;
    for (const img of document.images) {
      if (leaf(img.getAttribute('src') || '') === fromName) {
        img.src = toUrl;
        count++;
      }
    }
    for (const element of document.querySelectorAll('*')) {
      const background = getComputedStyle(element).backgroundImage;
      if (!background || background === 'none') continue;
      const swapped = background.replace(/url\(["']?([^"')]+)["']?\)/g, (whole, url) => (leaf(url) === fromName ? `url("${toUrl}")` : whole));
      if (swapped !== background) {
        element.style.setProperty('background-image', swapped, 'important');
        count++;
      }
    }
    return count;
  };
  return new Promise((resolve) => {
    let left = attempts;
    const step = () => {
      const count = swapOnce();
      if (count > 0 || --left <= 0) return resolve(count);
      setTimeout(step, stepMs);
    };
    step();
  });
}

function leafName(value) {
  const text = String(value || '');
  const name = text.replace(/\\/g, '/').split('/').pop();
  try {
    return /^file:/i.test(text) ? decodeURIComponent(name) : name;
  } catch {
    return name;
  }
}

function swapSource(fromName, toUrl) {
  return `(${swapScript.toString()})(${JSON.stringify(fromName)}, ${JSON.stringify(toUrl)}, ${SWAP_ATTEMPTS}, ${SWAP_STEP_MS})`;
}

// Replaces `placeholder` by the late icon once it arrives; resolves to how many pictures changed.
function applyLateIcon(win, placeholder, lateIcon) {
  if (!lateIcon || !placeholder) return Promise.resolve(0);
  return lateIcon.promise
    .then((file) => {
      if (!file || file === placeholder || win.isDestroyed()) return 0;
      return win.webContents.executeJavaScript(swapSource(leafName(placeholder), pathToFileURL(file).href), true);
    })
    .catch(() => 0);
}

/*
  Runs inside the popup page too. Every preset made by AW keeps the game's artwork in an inline
  `--artwork`, written when it receives the popup's data.
*/
function artworkScript(toUrl, attempts, stepMs) {
  return new Promise((resolve) => {
    let left = attempts;
    const step = () => {
      const painted = [...document.querySelectorAll('[style*="--artwork"]')];
      for (const element of painted) element.style.setProperty('--artwork', `url("${toUrl}")`);
      if (painted.length || --left <= 0) return resolve(painted.length);
      setTimeout(step, stepMs);
    };
    step();
  });
}

function artworkSource(toUrl) {
  return `(${artworkScript.toString()})(${JSON.stringify(toUrl)}, ${SWAP_ATTEMPTS}, ${SWAP_STEP_MS})`;
}

// Puts the game's artwork in once it arrives; resolves to how many cards took it.
function applyLateImage(win, lateImage) {
  if (!lateImage) return Promise.resolve(0);
  return lateImage.promise
    .then((file) => (!file || win.isDestroyed() ? 0 : win.webContents.executeJavaScript(artworkSource(pathToFileURL(file).href), true)))
    .catch(() => 0);
}

module.exports = {
  FAST_WAIT_MS,
  LATE_WAIT_MS,
  TROPHY_ICON,
  localFile,
  loadArtwork,
  withIconFallback,
  withArrivedPictures,
  swapSource,
  artworkSource,
  applyLateIcon,
  applyLateImage,
};
