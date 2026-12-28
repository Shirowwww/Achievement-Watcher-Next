'use strict';

// One conservative gate for every place that proposes an initial GBE configuration. Repair and
// diagnostic actions deliberately remain separate: this module answers only whether a game has no
// existing platform/fix ownership and is therefore safe to offer as a first-time GBE target.

const fs = require('fs');
const path = require('path');
const crackLoaderDetect = require('./crackLoaderDetect.js');
// Through the listing memo: inside one open scope (a right-click) the three walks below read each folder once.
const dirCache = require('./dirCache.js');
const unrealLayout = require('./unrealLayout.js');
const electronLayout = require('./electronLayout.js');
const exeDetect = require('../parser/exeDetect.js');
const launcherDetect = require('../parser/launcherDetect.js');
const sourceIdentity = require('./sourceIdentity.js');
const uplayR2Loader = require('../parser/uplayR2Loader.js');

const ALLOWED_SYSTEMS = new Set(['', 'pc', 'windows', 'steam']);
const OWN_EMULATOR_SOURCES = /(?:onlinefix|tenoke|ali213|smartsteamemu|universelan|hoodlum|codex|rune)/i;
// Scene cracks that ARE the steam_api dll: the one family a single game may opt to swap for GBE.
const REPLACEABLE_CRACK_SOURCES = /(?:tenoke|ali213|smartsteamemu|hoodlum|codex|rune)/i;
const NEVER_REPLACED_SOURCES = /(?:onlinefix|universelan)/i;
const REPLACEABLE_CRACK_LOADERS = new Set(['TENOKE', 'ALI213', 'CODEX / RUNE / scene emulator', 'Hoodlum / legacy emulator']);

function hasSteamApiDll(gameDir, { maxDepth = 4, maxDirectories = 600 } = {}) {
  if (!gameDir || !fs.existsSync(gameDir)) return false;
  // A packaged Unreal build keeps its dll six levels down, past the depth this walk stops at.
  if (unrealLayout.steamworksDlls(gameDir).length > 0) return true;
  // So does an Electron game's native Steam module (resources/app/.../native_modules/lib).
  if (electronLayout.nativeModuleDlls(gameDir).length > 0) return true;
  const queue = [{ dir: path.resolve(gameDir), depth: 0 }];
  let visited = 0;
  while (queue.length && visited < maxDirectories) {
    const { dir, depth } = queue.shift();
    visited++;
    const entries = dirCache.readdir(dir, { track: false });
    if (!entries) continue;
    for (const entry of entries) {
      if (entry.isFile() && /^steam_api(?:64)?\.dll$/i.test(entry.name)) return true;
      if (entry.isDirectory() && depth < maxDepth) queue.push({ dir: path.join(dir, entry.name), depth: depth + 1 });
    }
  }
  return false;
}

const isProgramFile = (entry) => entry.isFile() && /\.(?:dll|exe|so)$/i.test(entry.name);

function findExistingFix(gameDir, { maxDepth = 4, maxDirectories = 600 } = {}) {
  if (!gameDir || !fs.existsSync(gameDir)) return null;
  const queue = [{ dir: path.resolve(gameDir), depth: 0 }];
  let visited = 0;
  while (queue.length && visited < maxDirectories) {
    const { dir, depth } = queue.shift();
    visited++;
    const entries = dirCache.readdir(dir, { track: false });
    if (!entries) continue;
    // A loader runs beside a program file or names itself: asking every data folder (a port's romfs\
    // holds hundreds) cost seconds on the right-click that reads this.
    if (depth === 0 || entries.some(isProgramFile) || crackLoaderDetect.namesHoldLoaderFiles(entries.map((entry) => entry.name))) {
      const loader = crackLoaderDetect.detectWorkingCrackLoader(dir, { subfolders: false });
      if (loader) return { kind: 'loader', name: loader.name, path: dir, replaceable: loader.replaceable === true };
    }
    for (const entry of entries) {
      if (!entry.isDirectory()) continue;
      if (entry.name.toLowerCase() === 'steam_settings') {
        // The release loads its own renamed GBE build: replacing Valve's dll here breaks the game.
        const proxied = crackLoaderDetect.proxyLoadedRuntime(dir);
        if (proxied) return { kind: 'proxied-runtime', name: path.basename(proxied.runtime), path: dir };
        return { kind: 'steam-settings', name: 'GBE / Goldberg', path: path.join(dir, entry.name) };
      }
      if (depth < maxDepth) queue.push({ dir: path.join(dir, entry.name), depth: depth + 1 });
    }
  }
  // Same blind spot as above: a packaged Unreal build's own setup sits beside the engine's dll, an
  // Electron game's beside its native Steam module.
  for (const dir of [...unrealLayout.steamworksDllDirs(gameDir), ...electronLayout.nativeModuleDllDirs(gameDir)]) {
    const settings = path.join(dir, 'steam_settings');
    if (fs.existsSync(settings)) return { kind: 'steam-settings', name: 'GBE / Goldberg', path: settings };
  }
  return null;
}

// A loader the explicit replace action may take over: a scene crack whose runtime is its steam_api dll.
function isReplaceableCrack(existingFix) {
  return !!existingFix && existingFix.kind === 'loader' && existingFix.replaceable === true && REPLACEABLE_CRACK_LOADERS.has(existingFix.name);
}

// The crack or loader serving a folder, null when none does or when it is GBE's own setup. Asked for a
// game `inspect` refuses, whatever the reason: Fix all games must not write over it either.
function crackToKeep(gameDir) {
  const existingFix = findExistingFix(gameDir);
  return existingFix && existingFix.kind !== 'steam-settings' ? { name: existingFix.name, path: existingFix.path } : null;
}

/*
  `replaceCrack`: passed by the game menu's "replace the crack" and by Fix all games for the cracks the
  user ticked. The automatic fix never does, so a working scene crack stays untouched there.
*/
function inspect({ gameDir, gameName = '', source = '', system = '', isUbisoft = false, manual = false, allowManual = false, noAchievements = false, replaceCrack = false } = {}) {
  const normalizedSource = String(source || '').trim();
  const normalizedSystem = String(system || '').trim().toLowerCase();
  const isManualEntry = manual || /^manual$/i.test(normalizedSource);
  if (!gameDir || !fs.existsSync(gameDir)) return { eligible: false, reason: 'unknown-install-folder' };
  /*
    Steam publishes no achievements for this appid at all (achievements.js sets the flag only from a
    lookup that answered). The whole setup exists to record unlocks, so there is nothing to install:
    The Sims 4 was offered the fix, took a full GBE runtime, and got an achievements.json of "[]".
  */
  if (noAchievements) return { eligible: false, reason: 'no-achievements' };
  // Automatic/bulk generation must never target manual entries. The renderer may opt a single
  // manual PC game in explicitly from its context menu; every existing-fix/platform guard below
  // still applies before the write action is offered.
  if ((isManualEntry && !allowManual) || sourceIdentity.takesNoEmulatorFix(normalizedSource)) return { eligible: false, reason: 'unsupported-source' };
  const crackSource = replaceCrack && REPLACEABLE_CRACK_SOURCES.test(normalizedSource) && !NEVER_REPLACED_SOURCES.test(normalizedSource);
  // A mod, port or runtime that writes its own state file has no Steam emulator to set up.
  if (sourceIdentity.hasOwnRuntime(normalizedSource)) return { eligible: false, reason: 'own-runtime' };
  if (OWN_EMULATOR_SOURCES.test(normalizedSource) && !crackSource) return { eligible: false, reason: 'existing-source-fix' };
  if (!ALLOWED_SYSTEMS.has(normalizedSystem)) return { eligible: false, reason: 'unsupported-platform' };
  if (isUbisoft || normalizedSystem === 'uplay') return { eligible: false, reason: 'ubisoft' };
  // A manual executable can be an emulator or any ordinary desktop program. Only expose the GBE
  // write action when the selected folder already proves that the program actually uses Steam API.
  if (isManualEntry && allowManual && !hasSteamApiDll(gameDir)) return { eligible: false, reason: 'no-steam-api' };
  if (/^Steam\s*\(/i.test(normalizedSource) || launcherDetect.isOfficialLauncherInstall(gameDir)) {
    return { eligible: false, reason: 'official-launcher' };
  }
  /*
    Order matters here, because the reason is shown to somebody. A Ubisoft game sold on Steam ships
    BOTH layers - the Uplay one for the entitlement check, a Steam one for its achievements - so a
    Uplay loader in the folder is not on its own the reason such a game is left alone. When another
    emulator is already serving it, that is the reason, and saying "this is a Uplay game" instead
    sent anyone reading it after a fix that does not apply (seen on ZOMBI, served by ALI213).

    The refusals themselves are unchanged: a folder with a Uplay loader is still never rewritten by
    the GBE fix.
  */
  const existingFix = findExistingFix(gameDir);
  const crackToReplace = replaceCrack && isReplaceableCrack(existingFix);
  if (existingFix && !crackToReplace) return { eligible: false, reason: 'existing-fix', existingFix };
  if (uplayR2Loader.detectEmulator(gameDir).type !== 'none') return { eligible: false, reason: 'uplay-r2' };
  /*
    Nothing trustworthy to hang the runtime on. With no steam_api dll already in the tree, the only
    thing deciding where the setup lands is the detected executable - and an ambiguous match is a
    guess, which is how The Sims 4 got a steam_api64.dll beside its updater at the folder root while
    the game itself runs from Game\Bin. detectConfident exists for callers that must not guess, and
    a caller that writes dlls into somebody's game folder is one of them.
  */
  if (!hasSteamApiDll(gameDir) && !exeDetect.detectConfident(gameDir, gameName || '', { dllPaths: [] })) {
    return { eligible: false, reason: 'no-executable' };
  }
  if (crackToReplace) return { eligible: true, reason: 'replace-crack', crack: { name: existingFix.name, path: existingFix.path } };
  if (crackSource) return { eligible: true, reason: 'replace-crack', crack: { name: normalizedSource, path: gameDir } };
  return { eligible: true, reason: 'unconfigured' };
}

module.exports = { crackToKeep, findExistingFix, hasSteamApiDll, inspect, isReplaceableCrack };
