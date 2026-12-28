'use strict';

/*
  What the files of a game folder say about the Ubisoft achievement proxy (uplayProxy.js): which
  loaders it stands in for, whether their originals are there, and its ini. Read only, and below
  uplayR2.js, whose diagnosis reports it; planning, installing and removing sit above, in uplayProxy.js.
*/

const fs = require('fs');
const path = require('path');
const pe = require('../util/pe.js');
const { detectEmulator, isAchievementProxy } = require('./uplayR2Loader.js');

const INI_NAME = 'uplay_ach_map.ini';
const LOADER_RE = /^(?:uplay|upc)_r([12])_loader(?:64)?\.dll$/i;

function originalName(flavour, bits) {
  return `uplay_${flavour}_orig${bits}.dll`;
}

// What the folder's own loader files say: generation from the name, cross-checked with the exports,
// architecture from the PE header. Nothing is assumed from the game's title or the other loaders.
function describeLoader(file) {
  const match = path.basename(file).match(LOADER_RE);
  if (!match) return { issue: 'NOT_A_LOADER' };
  const flavour = `r${match[1]}`;
  const arch = pe.exeArch(file);
  if (!arch) return { issue: 'LOADER_NOT_PE' };
  const exports = pe.readExportNames(file);
  const family = flavour === 'r1' ? 'UPLAY_' : 'UPC_';
  if (!exports.some((name) => name.startsWith(family))) return { issue: 'LOADER_GENERATION_MISMATCH' };
  return { flavour, arch, bits: arch === 'x64' ? 64 : 32, exports };
}

// Each loader the proxy stands in front of: [{ loader, original }], read from the files on disk.
function installedProxies(gameDir, loaderPaths = null) {
  if (!gameDir || !fs.existsSync(gameDir)) return [];
  const loaders = loaderPaths || detectEmulator(gameDir).dll;
  const found = [];
  for (const loader of loaders) {
    if (!fs.existsSync(loader) || !isAchievementProxy(loader)) continue;
    const info = describeLoader(loader);
    const original = info.issue ? '' : path.join(path.dirname(loader), originalName(info.flavour, info.bits));
    found.push({ loader, original: original && fs.existsSync(original) ? original : '' });
  }
  return found;
}

function iniSteamAppid(iniFile) {
  try {
    const match = fs.readFileSync(iniFile, 'utf8').match(/^[ \t]*SteamAppId[ \t]*=[ \t]*(\d+)[ \t]*$/m);
    return match ? match[1] : '';
  } catch {
    return ''; // no ini: reported as such
  }
}

/*
  What a diagnosis says about a folder the proxy serves, or null when it serves none: the loaders it
  stands in for, its ini and Steam AppID, and an error when the original or the AppID is missing.
*/
function proxyReport(gameDir, loaderPaths = null) {
  const installed = installedProxies(gameDir, loaderPaths);
  if (installed.length === 0) return null;
  const iniFile = path.join(path.dirname(installed[0].loader), INI_NAME);
  const steamAppid = iniSteamAppid(iniFile);
  const issues = [];
  for (const entry of installed.filter((item) => !item.original)) {
    issues.push({ level: 'error', code: 'PROXY_ORIGINAL_MISSING', message: `${path.basename(entry.loader)} is the achievement proxy, but the original loader it forwards to is gone: the game cannot start. Remove the proxy.` });
  }
  if (!steamAppid) issues.push({ level: 'error', code: 'PROXY_NO_STEAM_APPID', message: `${INI_NAME} names no Steam AppID, so the proxy records nothing. Set the proxy up again.` });
  return { loaders: installed.map((entry) => entry.loader), originals: installed.map((entry) => entry.original).filter(Boolean), iniFile, steamAppid, issues };
}

module.exports = { INI_NAME, originalName, describeLoader, installedProxies, proxyReport };
