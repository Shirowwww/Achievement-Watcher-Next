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
const { canonicalSteamAppid } = require('./steamAppid.js');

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

function loaderAppid(gameDir, parseConfig) {
  const loader = crackLoaderDetect.detectWorkingCrackLoader(gameDir, { scanMemo: true });
  if (!loader || loader.replacedBy) return '';
  if (loader.name === 'ColdClient') {
    // A leftover ini names nothing: its loader and its game have to be there.
    const report = coldClient.diagnose({ loaderDir: loader.dir, gameDir });
    if (!report || report.problem || !report.loader) return '';
    return canonicalSteamAppid(coldClient.readConfig(loader.dir).appIdFromIni) || '';
  }
  for (const marker of loader.markers || []) {
    const appid = /\.ini$/i.test(marker) ? parseConfig(path.join(loader.dir, marker)) : '';
    if (appid) return appid;
  }
  return '';
}

/*
  `stated` are the steam_appid.txt files found for the install. Returns the appid its runtime uses
  ('' when they do not disagree or nothing can tell) and the other ids they name.
*/
function resolve({ gameDir, stated = [], parseConfig }) {
  const ids = [...new Set(stated.filter(Boolean).map(appidIn).filter(Boolean))];
  if (ids.length === 0) return { appid: '', others: [] };
  const appid = loaderAppid(gameDir, parseConfig);
  if (!appid || appid === SPACEWAR) return { appid: '', others: [] };
  return { appid, others: ids.filter((id) => id !== appid && id !== SPACEWAR) };
}

module.exports = { resolve };
