'use strict';

/*
  The library's real scan on an invented PC: every profile folder and AW's own data in a temp folder,
  every source off but the ones asked, and any outside address refused and noted.
*/

const dns = require('node:dns');
const fs = require('node:fs');
const Module = require('node:module');
const net = require('node:net');
const path = require('node:path');
const test = require('node:test');
const { makeTempDir } = require('./tempDir');
const dirFingerprint = require('../../app/util/dirFingerprint.js');

const ENV_FOLDERS = { AW_USER_DATA: 'userData', APPDATA: 'AppData', LOCALAPPDATA: 'LocalAppData', PUBLIC: 'Public', PROGRAMDATA: 'ProgramData', USERPROFILE: '', HOME: '' };
// On Linux these name folders outside HOME, a Wine prefix with the machine's own games among them.
const ENV_UNSET = ['WINEPREFIX', 'XDG_DATA_HOME', 'XDG_CONFIG_HOME', 'XDG_DATA_DIRS'];
// Ubisoft's shared tables, which any scan refreshes whatever the library holds.
const ANY_SCAN = new Set(['public-ubiservices.ubi.com', 'raw.githubusercontent.com']);
const LOCAL = new Set(['127.0.0.1', 'localhost', '::1']);

function redirectProfile(temp) {
  const saved = {};
  for (const [key, folder] of Object.entries(ENV_FOLDERS)) {
    saved[key] = process.env[key];
    process.env[key] = path.join(temp, folder);
  }
  for (const key of ENV_UNSET) {
    saved[key] = process.env[key];
    delete process.env[key];
  }
  return () => {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  };
}

// Every address asked for outside this PC; none is ever reached.
function refuseNetwork(asked) {
  const { fetch } = globalThis;
  const { lookup } = dns;
  const { connect } = net.Socket.prototype;
  globalThis.fetch = async (url) => {
    asked.push(String(url && url.url ? url.url : url));
    throw new Error('no network in this test');
  };
  dns.lookup = (host, options, done = options) => {
    if (LOCAL.has(host)) return lookup(host, options, done);
    asked.push(host);
    process.nextTick(done, Object.assign(new Error('no network in this test'), { code: 'ENOTFOUND' }));
    return {};
  };
  net.Socket.prototype.connect = function guarded(...args) {
    const [first] = Array.isArray(args[0]) ? args[0] : args;
    const host = first && typeof first === 'object' ? first.host : '';
    if (host && net.isIP(host) && !LOCAL.has(host)) asked.push(host);
    return connect.apply(this, args);
  };
  return () => {
    globalThis.fetch = fetch;
    dns.lookup = lookup;
    net.Socket.prototype.connect = connect;
  };
}

/**
 * @param {string} name of the temp folder
 * @param {{ invoke?: Function }} [main] what the main process answers, nothing by default
 */
function libraryScan(name, { invoke = async () => null } = {}) {
  const temp = makeTempDir(`aw-${name}-`);
  const userData = path.join(temp, 'userData');
  const asked = [];
  const undo = [redirectProfile(temp), refuseNetwork(asked)];
  fs.mkdirSync(path.join(userData, 'cfg'), { recursive: true });
  const load = Module._load;
  Module._load = function patched(request, ...rest) {
    if (request === 'electron') return { ipcRenderer: { sendSync: () => false, invoke, on() {}, send() {} } };
    if (request === '@electron/remote' || request.startsWith('@electron/remote/')) return {};
    return load.call(this, request, ...rest);
  };
  const achievements = require('../../app/parser/achievements.js');
  achievements.initDebug({ isDev: false, userDataPath: userData });
  test.after(() => {
    Module._load = load;
    for (const step of undo) step();
  });

  const optionOf = (sources, lang) => ({
    achievement: { lang, showHidden: true, timeMergeRecentFirst: false, mergeDuplicate: true },
    achievement_source: { ...OFF, ...sources },
    steam: { main: null },
    fastStart: true,
  });
  const scan = async (sources, { lang = 'english', forget = true } = {}) => {
    if (forget) {
      achievements.forgetInstallScanCache();
      achievements.forgetDiscoveryCache();
    }
    const games = await achievements.makeList(optionOf(sources, lang), () => {});
    return Array.isArray(games) ? games : [];
  };
  const overlayGame = (sources, appid, lang = 'english') => achievements.getSavedAchievementsForOverlay(optionOf(sources, lang), { appid });
  // The walked folders are this PC's own, none on a CI machine: only the files the games were read from count here.
  const unchangedSinceScan = () => achievements.scanInputsUnchanged({ ...achievements.getScanFingerprint(), dirs: dirFingerprint.capture([userData]) });
  const foldersUnchangedSinceScan = () => dirFingerprint.matches(achievements.getScanFingerprint().dirs);
  const askedForGames = () => asked.filter((address) => !ANY_SCAN.has(address));
  return { temp, userData, askedForGames, unchangedSinceScan, foldersUnchangedSinceScan, scan, overlayGame };
}

const OFF = Object.fromEntries(
  ['legitSteam', 'steamEmu', 'greenLuma', 'lumaPlay', 'runeUplay', 'gog', 'epic', 'xlln', 'socialClub', 'markerpatch', 'pcports', 'ubisoftOfficial', 'gogOfficial', 'epicOfficial', 'rockstarOfficial', 'psnLibrary', 'rpcs3', 'shadps4', 'kytyps5', 'ps4recomp', 'ps3recomp', 'ps5recomp', 'x360recomp', 'xenia', 'retroAchievements', 'xboxPc', 'ea', 'recomplauncher', 'trophynx', 'switchEmu', 'importCache'].map(
    (key) => [key, false]
  )
);

const unlockedOf = (game) => game.achievement.list.filter((entry) => entry.Achieved == 1).map((entry) => entry.name).sort();

module.exports = { libraryScan, unlockedOf };
