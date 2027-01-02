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

// A picture looked for in several places (util/wideArtwork.js, util/gamePictures.js): the first source
// that ends as a file on disk, or ''.
async function fetchFirst(sources, fetchIcon) {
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
  Fetches the pictures together and answers after `fastWaitMs` at the latest. A picture that has not
  come by then is left out; all but the game's icon also come back late ({ promise, value }), so they
  can be put in once they land. `wide` lists the sources of the wide art for a preset that wants it;
  `image`, the banner, then stands in for a game without. `own` lists those of the logo and the cover
  by name, for a preset that draws them.
*/
async function loadPictures({ icon, gameIcon, image, wide = null, own = null }, appid, { fetchIcon, fastWaitMs = FAST_WAIT_MS, lateWaitMs = LATE_WAIT_MS }) {
  const done = {};
  const track = (key, url, job = fetchLocal(fetchIcon, url, appid)) => {
    job.then((file) => {
      done[key] = file;
    });
    return job;
  };
  const jobs = { icon: track('icon', icon), gameIcon: track('gameIcon', gameIcon), image: track('image', image, wide ? fetchFirst([...wide, { url: image, appid }], fetchIcon) : undefined) };
  const names = Object.keys(own || {});
  for (const name of names) jobs[name] = track(name, '', fetchFirst(own[name], fetchIcon));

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
    pictures: byName(names, (name) => done[name]),
    latePictures: byName(names, (name) => late(name, own[name].length)),
  };
}

// { name: value } for the names that have one, null when none does.
function byName(names, valueOf) {
  const held = names.map((name) => [name, valueOf(name)]).filter(([, value]) => value);
  return held.length ? Object.fromEntries(held) : null;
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
  const landed = byName(Object.keys(data.latePictures || {}), (name) => data.latePictures[name].value);
  if (landed) arrived.pictures = { ...data.pictures, ...landed };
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
  `--artwork`, written when it receives the popup's data; its items that draw the banner, or a cover
  the game lacks, read it from the card (util/presetWords.js).
*/
function artworkScript(toUrl, attempts, stepMs) {
  return new Promise((resolve) => {
    let left = attempts;
    const step = () => {
      const painted = [...document.querySelectorAll('[style*="--artwork"]')];
      for (const element of painted) element.style.setProperty('--artwork', `url("${toUrl}")`);
      let count = painted.length;
      for (const node of document.querySelectorAll('[data-pic="banner"], [data-pic="cover"]')) {
        const key = `--pic-${node.getAttribute('data-pic')}`;
        const card = node.closest('.ach');
        const shown = card ? card.style.getPropertyValue(key) : '';
        if (!shown || (key === '--pic-cover' && !node.hasAttribute('data-empty'))) continue;
        card.style.setProperty(key, `url("${toUrl}")`);
        node.removeAttribute('data-empty');
        count++;
      }
      if (count || --left <= 0) return resolve(count);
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

/*
  Runs inside the popup page too: the items drawing the picture `name` read it from the card, where
  the page wrote that there was none (util/presetWords.js). A SAN card takes its logo itself.
*/
function pictureScript(name, toUrl, attempts, stepMs) {
  return new Promise((resolve) => {
    let left = attempts;
    const step = () => {
      let count = name === 'logo' && window.__awSanLogo ? window.__awSanLogo(toUrl) : 0;
      for (const node of document.querySelectorAll(`[data-pic="${name}"]`)) {
        const card = node.closest('.ach');
        if (!card || !card.style.getPropertyValue(`--pic-${name}`)) continue;
        card.style.setProperty(`--pic-${name}`, `url("${toUrl}")`);
        node.removeAttribute('data-empty');
        count++;
      }
      if (count || --left <= 0) return resolve(count);
      setTimeout(step, stepMs);
    };
    step();
  });
}

function pictureSource(name, toUrl) {
  return `(${pictureScript.toString()})(${JSON.stringify(name)}, ${JSON.stringify(toUrl)}, ${SWAP_ATTEMPTS}, ${SWAP_STEP_MS})`;
}

// Puts the game's logo and cover in once they arrive; resolves to how many items took one.
async function applyLatePictures(win, latePictures) {
  const put = Object.entries(latePictures || {}).map(async ([name, late]) => {
    try {
      const file = await late.promise;
      return !file || win.isDestroyed() ? 0 : await win.webContents.executeJavaScript(pictureSource(name, pathToFileURL(file).href), true);
    } catch {
      return 0;
    }
  });
  return (await Promise.all(put)).reduce((sum, count) => sum + count, 0);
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
  pictureSource,
  applyLateIcon,
  applyLateImage,
  applyLatePictures,
};
