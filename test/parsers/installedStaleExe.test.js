'use strict';

/*
  "Show only installed games" with a game moved to a storage drive: its save folder stays, its folder
  and the exe the user picked are gone. The picked exe is kept in cfg/exeList.db on purpose (the drive
  may come back), so the refresh that reads that list must check the file, not trust the entry.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const path = require('node:path');
const test = require('node:test');
const { makeTempDir } = require('../helpers/tempDir');
const { writePe } = require('../helpers/fakePe');

const userData = makeTempDir('aw-installed-stale-');
fs.mkdirSync(path.join(userData, 'cfg'), { recursive: true });

const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === 'electron') return { app: { getPath: () => userData }, ipcRenderer: { sendSync: () => false, invoke: async () => null } };
  if (request === '@electron/remote') return { app: { getPath: () => userData } };
  if (request.startsWith('@electron/remote/')) return {};
  return originalLoad.call(this, request, parent, isMain);
};

const app = path.join(__dirname, '..', '..', 'app');
const exeList = require(path.join(app, 'parser', 'exeList.js'));
const exeDetect = require(path.join(app, 'parser', 'exeDetect.js'));
const { appidsWithLaunchExe } = require(path.join(app, 'parser', 'installState.js'));
const { buildProvisionalGame } = require(path.join(app, 'parser', 'achievements.js'))._internal;

const APPID = '3010850';

// What the library refresh does after a scan: reconcile the launch list, then read it as install proof.
async function installedByLaunchList(games) {
  await exeList.reconcile(games);
  return appidsWithLaunchExe(await exeList.list(), {
    exists: fs.existsSync,
    isNonGameExe: (exe) => exeDetect.isKnownNonGameExe(path.basename(exe)),
  });
}

test('a game whose picked exe and folder are gone is not installed after a refresh, and is again once moved back', async () => {
  const drive = makeTempDir('aw-storage-');
  const gameDir = path.join(drive, 'Gears of War E Day');
  const exe = path.join(gameDir, 'FairlightConcept', 'Binaries', 'Win64', 'GoWEDay-Steam.exe');
  writePe(exe, 4096);
  await exeList.add({ appid: APPID, exe, args: '', picked: true });
  const saveDir = makeTempDir('aw-gse-save-');
  fs.writeFileSync(path.join(saveDir, 'achievements.json'), '{}');
  const record = { appid: APPID, source: 'Goldberg', data: { type: 'file', path: saveDir, exe } };
  const library = [{ appid: APPID, name: 'Gears of War: E-Day', source: 'Goldberg' }];

  assert.equal((await installedByLaunchList(library)).has(APPID), true, 'installed while the game is there');

  fs.rmSync(gameDir, { recursive: true, force: true });
  const away = await installedByLaunchList(library);

  const row = (await exeList.list()).find((e) => String(e.appid) === APPID);
  assert.equal(row.exe, exe, 'the picked exe is still remembered for when the drive comes back');
  assert.equal(away.has(APPID), false, 'a picked exe that is gone proves nothing');
  assert.equal(buildProvisionalGame(record).installed, false, 'neither does the save folder or the missing exe on the record');

  writePe(exe, 4096);
  assert.equal((await installedByLaunchList(library)).has(APPID), true, 'moved back in, installed again on the next refresh');
});

test('a known non-game exe never counts, even on disk', () => {
  const dir = makeTempDir('aw-nongame-');
  const exe = path.join(dir, 'R.exe');
  writePe(exe, 1024);
  const live = appidsWithLaunchExe([{ appid: '1', exe }], { exists: fs.existsSync, isNonGameExe: (file) => exeDetect.isKnownNonGameExe(path.basename(file)) });
  assert.equal(live.has('1'), false);
});
