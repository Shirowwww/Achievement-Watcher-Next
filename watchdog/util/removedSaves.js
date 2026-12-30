'use strict';

const fs = require('node:fs');
const path = require('node:path');

// A rewrite can delete the save first: only one still missing after this long was removed.
const REMOVE_CONFIRM_MS = 1000;

/*
  The saves deleted while they are watched: what one held is earned again once it comes back. In
  memory only, since the library still shows a removed game from the baseline on disk.
*/
function createRemovedSaves({ confirmMs = REMOVE_CONFIRM_MS } = {}) {
  const removed = new Map();
  const answered = new Map();
  const keyOf = (file) => path.resolve(file).toLowerCase();
  let count = 0;

  return {
    // `target` is a save or a folder above it. A root gone with it is a drive unplugged, not a reset.
    note(target, root) {
      const timer = setTimeout(() => {
        if (fs.existsSync(target) || !fs.existsSync(root)) return;
        count += 1;
        removed.set(keyOf(target), count);
      }, confirmMs);
      timer.unref();
    },

    // True once for each time `saveFile` was removed, alone or with its folder.
    take(saveFile) {
      const save = keyOf(saveFile);
      let last = 0;
      for (const [target, order] of removed) if (save === target || save.startsWith(target + path.sep)) last = Math.max(last, order);
      if (last <= (answered.get(save) || 0)) return false;
      answered.set(save, last);
      return true;
    },
  };
}

/*
  `baseline` without the unlocks the new save dates itself. An undated one cannot be told from a save
  put back from a copy, and stays known.
*/
function withoutRemoved(baseline, achievements) {
  const dated = new Set(achievements.filter((entry) => entry.Achieved && Number(entry.UnlockTime) > 0).map((entry) => String(entry.name).toUpperCase()));
  const present = new Set(achievements.filter((entry) => entry.Achieved).map((entry) => String(entry.name).toUpperCase()));
  return baseline.map((entry) => {
    const name = String(entry.name).toUpperCase();
    return dated.has(name) || !present.has(name) ? { ...entry, Achieved: false, UnlockTime: 0 } : entry;
  });
}

module.exports = { createRemovedSaves, withoutRemoved };
