'use strict';

/*
  The player's level and rank for the popups (<userData>/cfg/profileLevel.json). The library window counts the
  points and reports them here; a popup adds its own at once, since that window may be closed while
  the game runs. The next report replaces the sum, so a gain missed or counted twice never lasts.
*/

const fs = require('fs');
const path = require('path');
const { levelFor, rankFor } = require('../util/profileLevel.js');
const { writeFileAtomicSync } = require('../util/replaceFile.js');

function createProfileLevelStore({ userData, log = () => {} }) {
  const file = path.join(userData, 'cfg', 'profileLevel.json');
  let points;

  // null until the library has been counted once, or while the level is off: a popup then says nothing.
  function current() {
    if (points !== undefined) return points;
    try {
      const saved = JSON.parse(fs.readFileSync(file, 'utf8')).points;
      points = Number.isFinite(saved) && saved >= 0 ? saved : null;
    } catch {
      points = null;
    }
    return points;
  }

  function set(value) {
    const valid = value === null || (typeof value === 'number' && Number.isFinite(value) && value >= 0);
    if (!valid || value === current()) return;
    points = value;
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true });
      writeFileAtomicSync(file, JSON.stringify({ points }));
    } catch (err) {
      log(`[profile-level] not saved: ${err.message || err}`);
    }
  }

  return {
    set,
    gain: (value) => {
      if (current() !== null && value > 0) set(current() + value);
    },
    level: () => (current() === null ? null : levelFor(current()).level),
    rank: () => (current() === null ? null : rankFor(current())),
  };
}

module.exports = { createProfileLevelStore };
