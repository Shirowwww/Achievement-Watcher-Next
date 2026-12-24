'use strict';

/*
  The appid an install really runs under when its steam_appid.txt names another: a ColdClient loader
  hands over its own AppId= and a scene crack reads its ini. Listing the other one made a second,
  empty card of the same copy (Dishonored RHCP). Under plain GBE that file can simply be wrong, and
  Game Health repairs it, so nothing is concluded there.
*/

const fs = require('fs');
const path = require('path');
const coldClient = require('./coldClient.js');
const crackLoaderDetect = require('./crackLoaderDetect.js');
const dirCache = require('./dirCache.js');
const { canonicalSteamAppid } = require('./steamAppid.js');
const { pathKey } = require('./winHosts.js');

// Valve's test app: online fixes and tools put it in games it says nothing about.
const SPACEWAR = '480';

function appidIn(file) {
  try {
    const match = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '').match(/^\s*([0-9]+)/);
    return (match && canonicalSteamAppid(match[1])) || '';
  } catch {
    return '';
  }
}

// The appid the loader serving `gameDir` hands over, '' when it names none.
function loaderAppid(gameDir, parseConfig, stated = null) {
  const loader = crackLoaderDetect.detectWorkingCrackLoader(gameDir, { scanMemo: true });
  if (!loader || loader.replacedBy) return '';
  // Beside the file it contradicts: the search also reaches loaders further down, another game's (#295).
  const beside = (file) => [path.dirname(file), path.dirname(path.dirname(file))].slice(0, /^steam_settings$/i.test(path.basename(path.dirname(file))) ? 2 : 1);
  if (stated && !stated.some((file) => beside(file).some((dir) => pathKey(dir) === pathKey(loader.dir)))) return '';
  if (loader.name === 'ColdClient') {
    // A leftover ini names nothing: its loader and its game have to be there.
    const report = coldClient.diagnose({ loaderDir: loader.dir, gameDir });
    if (!report || report.problem || !report.loader) return '';
    return canonicalSteamAppid(coldClient.readConfig(loader.dir).appIdFromIni) || '';
  }
  // Markers are lowercase, the file on a Linux disk may not be (ALI213.ini).
  const names = dirCache.readdirNames(loader.dir) || [];
  for (const marker of loader.markers || []) {
    const name = /\.ini$/i.test(marker) && names.find((entry) => entry.toLowerCase() === marker);
    const appid = name ? parseConfig(path.join(loader.dir, name)) : '';
    if (appid) return appid;
  }
  return '';
}

/*
  `stated` are the steam_appid.txt files found for the install. Returns the appid its runtime uses
  ('' when they do not disagree or nothing can tell) and the other ids they name.
*/
function resolve({ gameDir, stated = [], parseConfig }) {
  const files = stated.filter((file) => file && appidIn(file));
  const ids = [...new Set(files.map(appidIn))];
  if (ids.length === 0) return { appid: '', others: [] };
  const appid = loaderAppid(gameDir, parseConfig, files);
  if (!appid || appid === SPACEWAR) return { appid: '', others: [] };
  return { appid, others: ids.filter((id) => id !== appid && id !== SPACEWAR) };
}

module.exports = { resolve, loaderAppid, SPACEWAR };
