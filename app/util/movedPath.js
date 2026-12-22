'use strict';

/*
  A path a port's launcher saved before the player moved the port to another folder or drive: the
  same last folders, looked for again around the port's new place. A few stats, never a walk.
  Synchronous: the Watchdog loads the port readers through sharedAppModule.
*/

const fs = require('fs');
const path = require('path');
const { isMissing } = require(path.join(__dirname, 'fsProbe.js'));
const { allowedFromConfig } = require(path.join(__dirname, 'winHosts.js'));

// How far above the port a moved sibling (DATA beside bloodborne-pc) is looked for.
const MAX_LEVELS_UP = 3;
// How many of the saved path's last names are kept, longest first.
const MAX_TAIL = 4;

function exists(file) {
  if (isMissing(file)) return false;
  try {
    fs.lstatSync(file);
    return true;
  } catch {
    return false;
  }
}

const sameText = (a, b) => (process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b);

/*
  `saved` as it is when it still exists or names nothing absolute, else the first existing path
  ending with its last names under `anchor` or one of its parents, else `saved` unchanged.
*/
function relocated(saved, anchor, accept = exists) {
  const text = typeof saved === 'string' ? saved : '';
  // A share on another server is never even probed: opening it sends the Windows login there.
  if (!text || !anchor || !path.isAbsolute(text) || !allowedFromConfig(text, anchor) || exists(text)) return text;
  const names = text.split(/[\\/]+/).filter((name) => name && name !== '.' && name !== '..');
  const bases = [];
  for (let dir = path.resolve(String(anchor)), level = 0; level <= MAX_LEVELS_UP; level++) {
    bases.push(dir);
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  // The first name is the old drive or top folder: it is the part that moved.
  for (let size = Math.min(MAX_TAIL, names.length - 1); size >= 1; size--) {
    const tail = names.slice(-size);
    for (const base of bases) {
      const candidate = path.join(base, ...tail);
      if (!sameText(candidate, text) && accept(candidate)) return candidate;
    }
  }
  return text;
}

module.exports = { relocated };
