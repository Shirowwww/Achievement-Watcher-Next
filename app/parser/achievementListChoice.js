'use strict';

/*
  Which list a recompiled Switch port shows when it has two: TrophyNX's, scored on its save
  (switchPorts.js), or the achievements built into the port. Picked per game from its right-click
  menu; the Watchdog reads the same file at each save, so a new choice needs no restart.
*/

const path = require('path');
const { userDataDir } = require('../util/userDataPath.js');
const { writeFileAtomicSync } = require('../util/replaceFile.js');
const { readJsonMap } = require('../util/jsonMap.js');

const TROPHYNX = 'trophynx';
const OWN = 'own';
const CHOICES = new Set([TROPHYNX, OWN]);

let dataDirOverride = '';
const file = () => path.join(dataDirOverride || userDataDir(), 'cfg', 'achievementListChoice.json');

// 'trophynx' | 'own' | null (no choice made: switchPorts.js picks).
function get(appid) {
  const value = readJsonMap(file())[String(appid)];
  return CHOICES.has(value) ? value : null;
}

// Anything but the two lists clears the choice.
function set(appid, value) {
  const map = readJsonMap(file(), { strict: true });
  if (CHOICES.has(value)) map[String(appid)] = value;
  else delete map[String(appid)];
  writeFileAtomicSync(file(), JSON.stringify(map));
}

// Tests keep the choices out of the real data folder.
module.exports = { TROPHYNX, OWN, get, set, file, _setDataDir: (dir) => (dataDirOverride = dir || '') };
