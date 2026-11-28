'use strict';

/*
  The first-start guide counts what each folder holds with the library's own readers. It used to ask
  only the emulator-config reader, which answers nothing for an appid-named save root, so a GSE
  Saves folder full of games was reported as holding none.
*/

const assert = require('node:assert/strict');
const Module = require('node:module');
const test = require('node:test');
const fs = require('node:fs');
const path = require('node:path');
const { makeTempDir } = require('../helpers/tempDir');

const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === 'electron') return { ipcRenderer: { sendSync: () => false, invoke: async () => null } };
  if (request === '@electron/remote' || request.startsWith('@electron/remote/')) return {};
  return originalLoad.call(this, request, parent, isMain);
};
const achievements = require('../../app/parser/achievements.js');
achievements.initDebug({ isDev: false, userDataPath: makeTempDir('aw-preview-logs-') });
test.after(() => {
  Module._load = originalLoad;
});

const EVERY_SOURCE = { steamEmu: true, rpcs3: true, shadps4: true, kytyps5: true, xenia: true, xlln: true, markerpatch: true, madnesspatch: true, pcports: true, socialClub: true, ps4recomp: true };

function write(file, content) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
}

test('an appid-named save root counts every game it holds, as the library will list them', async () => {
  const root = path.join(makeTempDir('aw-preview-'), 'GSE Saves');
  write(path.join(root, '400', 'achievements.json'), '{}');
  write(path.join(root, '1086940', 'achievements.json'), '{}');
  fs.mkdirSync(path.join(root, 'settings'), { recursive: true });

  const games = await achievements.previewWatchedFolder(root, EVERY_SOURCE);
  assert.deepEqual(games.map((g) => [g.appid, g.source]).sort(), [
    ['1086940', 'Goldberg'],
    ['400', 'Goldberg'],
  ]);
});

// #188: SanctuaryPort prepares game/image like a native PS4 port, so both readers claimed the install.
test('a recompiled port read by its own file is not listed a second time by the generic PS4 reader', async () => {
  const fixture = require('../helpers/ps4Recomp.js');
  const ps4Recomp = require('../../app/parser/ps4Recomp.js');
  const root = path.join(makeTempDir('aw-preview-d3-'), 'SanctuaryPort');
  write(path.join(root, 'SanctuaryPort.exe'), 'MZ');
  write(path.join(root, 'user', 'trophies.txt'), '47 1794539940\n');
  write(path.join(root, 'game', 'image', 'CUSA00434', 'boot.bin'), 'boot');
  write(path.join(root, 'trophy.key'), fixture.TEST_KEY);
  fixture.makeGameDump(path.join(root, 'game', 'prepared', 'CUSA00434'), {
    titleId: 'CUSA00434',
    title: 'Diablo III: Reaper of Souls',
    sets: [{ slot: 0, npcommid: 'NPWR06063_00', title: 'Diablo III: Reaper of Souls' }],
  });
  assert.equal(ps4Recomp.scan(root).length, 1, 'the generic reader does see a port there');

  const games = await achievements.previewWatchedFolder(root, EVERY_SOURCE);
  assert.deepEqual(
    games.map((g) => g.appid),
    ['pcports-sanctuary']
  );
});

test('an RPCS3 portable install counts the trophy sets under its own dev_hdd0', async () => {
  const root = path.join(makeTempDir('aw-preview-rpcs3-'), 'rpcs3-v0.0.37-18022-9c93ec0b_win64_msvc');
  write(path.join(root, 'rpcs3.exe'), 'MZ');
  write(path.join(root, 'dev_hdd0', 'home', '00000001', 'trophy', 'NPWR00135_00', 'TROPCONF.SFM'), '<trophyconf/>');
  write(path.join(root, 'dev_hdd0', 'home', '00000001', 'trophy', 'NPWR00987_00', 'TROPCONF.SFM'), '<trophyconf/>');

  const games = await achievements.previewWatchedFolder(root, EVERY_SOURCE);
  assert.deepEqual(games.map((g) => [g.appid, g.source]).sort(), [
    ['NPWR00135_00', 'RPCS3 Emulator'],
    ['NPWR00987_00', 'RPCS3 Emulator'],
  ]);
});

// Settings > Folders said "does not look like a supported achievement folder" under an RPCS3 install
// it had just accepted: its count read Steam emulator saves only, so every other reader answered 0.
test('Settings counts a folder just added with the library readers and the sources switched on', () => {
  const { rendererSource } = require('../helpers/rendererSource');
  const body = rendererSource().match(/async function reportFolderScan\(dir\) \{[\s\S]*?\n {4}\}/);
  assert.ok(body, 'Settings reports what a folder just added holds');
  assert.match(body[0], /achievements\.previewWatchedFolder\(dir, [^)]*achievement_source/);
  assert.doesNotMatch(body[0], /userDir\.scan\(/);
});

test('a folder with nothing to read holds nothing, and a source switched off reads nothing', async () => {
  const empty = makeTempDir('aw-preview-empty-');
  write(path.join(empty, 'readme.txt'), 'hello');
  assert.deepEqual(await achievements.previewWatchedFolder(empty, EVERY_SOURCE), []);

  const root = path.join(makeTempDir('aw-preview-off-'), 'GSE Saves');
  write(path.join(root, '400', 'achievements.json'), '{}');
  assert.deepEqual(await achievements.previewWatchedFolder(root, { ...EVERY_SOURCE, steamEmu: false }), []);
});
