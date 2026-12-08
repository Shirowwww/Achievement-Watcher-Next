'use strict';

/*
  Dead Space 2 with MarkerPatch, also owned on Steam: the Watchdog announced 27 unlocks while the
  library kept showing the 18 of its stored scan. The library reads the same settings.txt the
  Watchdog does, so the stored library must notice when that file changes, and the Steam record
  (a game with no Steam achievements) must neither absorb nor hide the patch's tile.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const path = require('node:path');
const test = require('node:test');
const { makeTempDir } = require('../helpers/tempDir');
const { makeInstall, sampleRows, settingsText } = require('../helpers/markerpatch');

process.env.AW_USER_DATA = makeTempDir('aw-patched-stale-userdata-');
const envRoot = makeTempDir('aw-patched-stale-env-');
for (const name of ['XDG_DATA_HOME', 'XDG_CONFIG_HOME', 'WINEPREFIX']) delete process.env[name];
process.env.USERPROFILE = envRoot;
process.env.HOME = envRoot;
process.env.APPDATA = path.join(envRoot, 'AppData', 'Roaming');
process.env.LOCALAPPDATA = path.join(envRoot, 'AppData', 'Local');
process.env.PUBLIC = path.join(envRoot, 'Public');
process.env.PROGRAMDATA = path.join(envRoot, 'ProgramData');

const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === 'electron') return { ipcRenderer: { sendSync: () => false, send: () => {}, invoke: async () => null } };
  if (request === '@electron/remote' || request.startsWith('@electron/remote/')) return {};
  return originalLoad.call(this, request, parent, isMain);
};

const achievements = require('../../app/parser/achievements.js');
const markerpatch = require('../../app/parser/markerpatch.js');
const madnesspatch = require('../../app/parser/madnesspatch.js');
const scanFingerprint = require('../../app/util/scanFingerprint.js');
const { scanInputFiles, consolidateDiscoveryList, mergeCrossSourceDuplicates } = achievements._internal;

achievements.initDebug({ isDev: false, userDataPath: process.env.AW_USER_DATA });
markerpatch.setIconRoot(path.join(process.env.AW_USER_DATA, 'icon_cache', 'markerpatch'));

// The report's unlocks, by the line of the mod's en.txt: 18 earned before the stored scan, 9 after.
const STORED_BITS = [1, 2, 3, 4, 5, 6, 8, 9, 10, 18, 24, 28, 34, 35, 47, 48, 49, 50];
const LATER_BITS = [11, 12, 13, 14, 15, 16, 23, 26, 33];
const TOTAL_WITH_SEVERED = 59;

function writeState(file, bits, mtimeSeconds) {
  let flag = 0n;
  for (const bit of bits) flag |= 1n << BigInt(bit);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `Display.Width = 2560\n${settingsText(String(flag & 0xffffffffn), String(flag >> 32n))}`);
  fs.utimesSync(file, mtimeSeconds, mtimeSeconds);
}

function achievedIds(game) {
  return game.achievement.list.filter((entry) => entry.Achieved).map((entry) => entry.name).sort();
}

test('a MarkerPatch save written after the stored scan is read again, beside the Steam copy', async () => {
  const libraryRoot = makeTempDir('aw-patched-stale-lib-');
  const install = makeInstall(libraryRoot, 'Dead Space 2', { rows: sampleRows(TOTAL_WITH_SEVERED), total: TOTAL_WITH_SEVERED });
  const stateFile = path.join(process.env.LOCALAPPDATA, 'EA Games', 'Dead Space 2', 'settings.txt');
  writeState(stateFile, STORED_BITS, 1_765_000_000);

  const patched = markerpatch.scan(install)[0];
  const steamOwned = {
    appid: markerpatch.STEAM_APPID,
    name: 'Dead Space 2',
    source: 'Steam (player)',
    data: { type: 'steamAPI', userID: { user: '1', name: 'player' }, cachePath: path.join(envRoot, 'Steam', 'appcache', 'stats'), installed: true },
  };
  const option = { achievement: { lang: 'english', mergeDuplicate: true }, achievement_source: {}, steam: { main: null }, fastStart: true };

  // Either discovery order: two records, two appids, nothing folded into the Steam copy.
  for (const order of [[patched, steamOwned], [steamOwned, patched]]) {
    const list = mergeCrossSourceDuplicates(consolidateDiscoveryList(order));
    assert.deepEqual(list.map((record) => String(record.appid)).sort(), [markerpatch.STEAM_APPID, markerpatch.APPID].sort());
    assert.equal(list.find((record) => record.appid === markerpatch.APPID).data.type, 'markerpatch');
  }

  const list = consolidateDiscoveryList([steamOwned, patched]);
  const fingerprint = {
    dirs: [[libraryRoot, fs.statSync(libraryRoot).mtimeMs]],
    files: scanFingerprint.captureFiles(scanInputFiles(list, option.achievement_source)),
  };
  assert.ok(
    fingerprint.files.some(([file]) => path.resolve(file).toLowerCase() === path.resolve(stateFile).toLowerCase()),
    'settings.txt is part of what the stored library is checked against'
  );
  const stored = await achievements.getSavedAchievementsForAppid(option, patched, list);
  assert.equal(stored.achievement.unlocked, STORED_BITS.length);
  assert.equal(stored.achievement.total, TOTAL_WITH_SEVERED);
  assert.equal(achievements.scanInputsUnchanged(fingerprint), true, 'nothing moved yet: reusing the stored library is right');

  // The game unlocks nine more while the window is closed, as the Watchdog announced them.
  writeState(stateFile, [...STORED_BITS, ...LATER_BITS], 1_765_100_000);

  assert.equal(achievements.scanInputsUnchanged(fingerprint), false, 'the stored library is no longer trusted');
  const fresh = await achievements.getSavedAchievementsForAppid(option, patched, list);
  assert.equal(fresh.achievement.unlocked, STORED_BITS.length + LATER_BITS.length);
  const announced = markerpatch.getAchievements(patched.data).map((entry) => entry.id).sort();
  assert.deepEqual(achievedIds(fresh), announced, 'the library shows exactly what the Watchdog reads');
});

test('a MadnessPatch profile save is part of what the stored library is checked against', () => {
  const root = path.join(makeTempDir('aw-madness-stale-'), 'CheckPoint');
  const profileFile = path.join(root, 'Profile1', madnesspatch.STATE_FILE);
  fs.mkdirSync(path.dirname(profileFile), { recursive: true });
  fs.writeFileSync(profileFile, 'UnlockFlag = 3\n');

  const files = madnesspatch.stateFiles([root]);

  assert.deepEqual(files, [root, profileFile]);
});

test('a separate unlock state file of a record counts for the reuse check', () => {
  const files = achievements._internal.achievementDataFiles([
    { appid: 'NPWR00001_00', data: { type: 'shadps4', path: 'C:/shadPS4/trophy/NPWR00001_00', statePath: 'C:/shadPS4/user/1/trophy.xml' } },
  ]);

  assert.deepEqual(files, ['C:/shadPS4/trophy/NPWR00001_00', 'C:/shadPS4/user/1/trophy.xml']);
});
