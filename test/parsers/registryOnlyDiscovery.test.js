'use strict';

// The background poll's periodic pass, once the folders the last discovery read are proven
// unchanged: it re-reads the launcher databases and the registry, and walks no game folder. On a
// library of hard drives that walk was the noise heard every 15 minutes (#244).

const assert = require('assert');
const fs = require('fs');
const Module = require('module');
const os = require('os');
const path = require('path');
const test = require('node:test');

const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === 'electron') return { ipcRenderer: { sendSync: () => false, invoke: async () => null } };
  if (request === '@electron/remote' || request.startsWith('@electron/remote/')) return {};
  return originalLoad.call(this, request, parent, isMain);
};

const achievements = require('../../app/parser/achievements.js');
const libraryDirs = require('../../app/parser/libraryDirs.js');
const steam = require('../../app/parser/steam.js');

const APPID = '1478500';

function writeBytes(file, size) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, Buffer.alloc(size, 1));
}

test('the registry pass walks no game folder, finds no folder-only game and leaves the folder baseline alone', async (t) => {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-registry-only-user-'));
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-registry-only-root-'));
  const envRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-registry-only-env-'));
  const gameDir = path.join(root, 'Deep Game');

  const envKeys = ['APPDATA', 'LOCALAPPDATA', 'PUBLIC', 'PROGRAMDATA', 'USERPROFILE'];
  const oldEnv = Object.fromEntries(envKeys.map((key) => [key, process.env[key]]));
  process.env.APPDATA = path.join(envRoot, 'AppData');
  process.env.LOCALAPPDATA = path.join(envRoot, 'LocalAppData');
  process.env.PUBLIC = path.join(envRoot, 'Public');
  process.env.PROGRAMDATA = path.join(envRoot, 'ProgramData');
  process.env.USERPROFILE = envRoot;

  writeBytes(path.join(gameDir, 'Deep Game.exe'), 1024);
  writeBytes(path.join(gameDir, 'steam_api64.dll'), 1024);
  fs.writeFileSync(path.join(gameDir, 'steam_appid.txt'), APPID);
  // A tree under the game like a real install's, which the full pass walks into.
  for (let i = 0; i < 5; i++) fs.mkdirSync(path.join(gameDir, 'data', `pack${i}`, 'nested'), { recursive: true });

  achievements.initDebug({ isDev: false, userDataPath: userData });
  await libraryDirs.save([root]);
  const originalFind = libraryDirs.find;
  libraryDirs.find = async () => [];
  const originalFindAppidByName = steam.findAppidByName;
  steam.findAppidByName = async () => null;
  const originalReaddirSync = fs.readdirSync;

  t.after(() => {
    fs.readdirSync = originalReaddirSync;
    steam.findAppidByName = originalFindAppidByName;
    libraryDirs.find = originalFind;
    Module._load = originalLoad;
    for (const [key, value] of Object.entries(oldEnv)) {
      if (value == null) delete process.env[key];
      else process.env[key] = value;
    }
    fs.rmSync(userData, { recursive: true, force: true });
    fs.rmSync(root, { recursive: true, force: true });
    fs.rmSync(envRoot, { recursive: true, force: true });
  });

  const option = { achievement_source: { steamEmu: true }, steam: { main: null } };
  const full = await achievements.detectInstalledAppids(option);
  assert.ok(full.includes(APPID), `the full pass finds the install (got ${full.join(', ')})`);
  const baseline = achievements.getDiscoverFingerprint();
  assert.ok(Array.isArray(baseline) && baseline.length > 0);

  const readUnderRoot = [];
  const rootKey = path.resolve(root).toLowerCase();
  fs.readdirSync = function spiedReaddirSync(dir, ...rest) {
    if (path.resolve(String(dir)).toLowerCase().startsWith(rootKey)) readUnderRoot.push(String(dir));
    return originalReaddirSync.call(this, dir, ...rest);
  };

  const registryOnly = await achievements.detectRegistryAppids(option);

  assert.deepStrictEqual(readUnderRoot, [], 'no folder of the game library is listed');
  assert.ok(!registryOnly.includes(APPID), 'a game only a folder walk can find is not reported by this pass');
  assert.deepStrictEqual(achievements.getDiscoverFingerprint(), baseline, 'the folder baseline of the full pass is kept as it was');
});
