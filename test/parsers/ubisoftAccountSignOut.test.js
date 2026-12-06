'use strict';

// Signing out of the Ubisoft account takes its games out of the library at the scan that follows,
// even one served from the discovery a scan made moments before; a game this PC holds stays.

const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const path = require('node:path');
const test = require('node:test');
const { makeTempDir } = require('../helpers/tempDir');

const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === 'electron') return { ipcRenderer: { sendSync: () => false, invoke: async () => null } };
  if (request === '@electron/remote' || request.startsWith('@electron/remote/')) return {};
  return originalLoad.call(this, request, parent, isMain);
};

const ENV_KEYS = ['USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'PUBLIC', 'PROGRAMDATA', 'HOME', 'XDG_DATA_HOME', 'XDG_CONFIG_HOME', 'WINEPREFIX'];
const oldEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
const envRoot = makeTempDir('aw-ubi-signout-env-');
const userData = makeTempDir('aw-ubi-signout-user-');
process.env.USERPROFILE = envRoot;
process.env.HOME = envRoot;
for (const key of ['XDG_DATA_HOME', 'XDG_CONFIG_HOME', 'WINEPREFIX']) delete process.env[key];
process.env.APPDATA = path.join(envRoot, 'AppData', 'Roaming');
process.env.LOCALAPPDATA = path.join(envRoot, 'AppData', 'Local');
process.env.PUBLIC = path.join(envRoot, 'Public');
process.env.PROGRAMDATA = path.join(envRoot, 'ProgramData');
for (const key of ['APPDATA', 'LOCALAPPDATA', 'PROGRAMDATA']) fs.mkdirSync(process.env[key], { recursive: true });
fs.mkdirSync(path.join(process.env.PUBLIC, 'Desktop'), { recursive: true });

test.after(() => {
  for (const [key, value] of Object.entries(oldEnv)) {
    if (value == null) delete process.env[key];
    else process.env[key] = value;
  }
  fs.rmSync(envRoot, { recursive: true, force: true });
  fs.rmSync(userData, { recursive: true, force: true });
});

const achievements = require('../../app/parser/achievements.js');
const account = require('../../app/parser/ubisoftAccount.js');
const libraryDirs = require('../../app/parser/libraryDirs.js');
const scanFingerprint = require('../../app/util/scanFingerprint.js');
const { buildProvisionalGame, scanInputFiles } = achievements._internal;

const ACCOUNT_ONLY = '990101';
const LOCAL = '990102';
const OPTION = { achievement_source: { ubisoftOfficial: true }, steam: { main: null } };

function accountLibrary(...ids) {
  return {
    version: 1,
    userId: '0f1e2d3c-4b5a-4968-8776-655443322110',
    locale: 'en-US',
    fetchedAt: Date.now(),
    owned: ids.length,
    games: ids.map((productId) => ({
      productId,
      spaceId: '11111111-aaaa-4aaa-8aaa-111111111111',
      name: `Game ${productId}`,
      achievements: [{ id: '1', title: 'One', description: '', icon: '', unlockedAt: 0 }],
    })),
  };
}

// A game Ubisoft Connect holds on this PC: its achievements archive and a spool with one unlock.
function seedLocalGame(productId) {
  const archives = path.join(process.env.PROGRAMDATA, 'Ubisoft', 'Ubisoft Game Launcher', 'cache', 'achievements');
  fs.mkdirSync(archives, { recursive: true });
  fs.writeFileSync(path.join(archives, `${productId}_abcdef`), 'zip');
  const spoolDir = path.join(process.env.LOCALAPPDATA, 'Ubisoft Game Launcher', 'spool', 'user-1');
  fs.mkdirSync(spoolDir, { recursive: true });
  fs.writeFileSync(path.join(spoolDir, `${productId}.spool`), Buffer.from([0x0a, 0x00]));
}

const discovered = async () => (await achievements.detectInstalledAppids(OPTION)).filter((id) => id === `uplay-${ACCOUNT_ONLY}` || id === `uplay-${LOCAL}`).sort();

test('signing out drops the account-only games from the next scan, and keeps the local one', async () => {
  achievements.initDebug({ isDev: false, userDataPath: userData });
  await libraryDirs.save([]);
  seedLocalGame(LOCAL);
  account.writeLibrary(userData, accountLibrary(ACCOUNT_ONLY, LOCAL));

  assert.deepEqual(await discovered(), [`uplay-${ACCOUNT_ONLY}`, `uplay-${LOCAL}`]);

  // What the sign-out does (electron/ubisoftAccount.js), then the scan it asks for, seconds later.
  account.clearLibrary(userData);

  assert.deepEqual(await discovered(), [`uplay-${LOCAL}`]);
});

test('an account-only game whose account library is gone is not kept as a provisional card', () => {
  const record = {
    appid: `uplay-${ACCOUNT_ONLY}`,
    source: 'Ubisoft Connect',
    data: { type: 'ubisoftOfficial', uplayId: ACCOUNT_ONLY, gameDir: null, path: account.libraryDir(userData), account: true, title: 'Game' },
  };
  account.writeLibrary(userData, accountLibrary(ACCOUNT_ONLY));
  assert.ok(buildProvisionalGame(record), 'signed in, a failed load still shows the game');

  account.clearLibrary(userData);

  assert.equal(buildProvisionalGame(record), null);
});

test('a stored library is not reused once the account library it was built from changed', () => {
  account.writeLibrary(userData, accountLibrary(ACCOUNT_ONLY));
  const stored = scanFingerprint.captureFiles(scanInputFiles([], OPTION.achievement_source));

  account.clearLibrary(userData);

  assert.notDeepEqual(scanFingerprint.captureFiles(scanInputFiles([], OPTION.achievement_source)), stored);
});
