'use strict';

/*
  The reported Uncharted layout (#266): the port in Games/uncharted-windows, a copy of it in each
  game's own "Launcher" folder, all added to Settings, the copies listed first. Every copy reads the
  same launcher settings, so each one finds the three games: the library must keep the copy whose
  <user>/trophy/<NP id>.log holds the unlocks, not the first folder listed.
*/
const assert = require('node:assert/strict');
const Module = require('node:module');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { makeTempDir } = require('../helpers/tempDir');

const temp = makeTempDir('aw-ps4copies-');
const userData = path.join(temp, 'userData');
const realAppData = process.env.APPDATA;
const appData = path.join(temp, 'AppData');
process.env.APPDATA = appData;
process.env.AW_USER_DATA = userData;
const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === 'electron') return { ipcRenderer: { sendSync: () => false, invoke: async () => null } };
  if (request === '@electron/remote' || request.startsWith('@electron/remote/')) return {};
  return originalLoad.call(this, request, parent, isMain);
};
const achievements = require('../../app/parser/achievements.js');
const ps4Recomp = require('../../app/parser/ps4Recomp.js');
const fixture = require('../helpers/ps4Recomp.js');

achievements.initDebug({ isDev: false, userDataPath: userData });
ps4Recomp.setDataRoot(userData);

test.after(() => {
  Module._load = originalLoad;
  if (realAppData === undefined) delete process.env.APPDATA;
  else process.env.APPDATA = realAppData;
});

const NP_IDS = { u1: 'NPWR09798_00', u2: 'NPWR09799_00', u3: 'NPWR09801_00' };
const FOLDERS = { u1: 'Uncharted - Drakes Fortune', u2: 'Uncharted 2 - Among Thieves', u3: 'Uncharted 3 - Drakes Deception' };
const TITLES = { u1: "Uncharted: Drake's Fortune Remastered", u2: 'Uncharted 2: Among Thieves Remastered', u3: "Uncharted 3: Drake's Deception Remastered" };
const LOCAL_TITLES = { u1: 'Uncharted : Drake’s Fortune Remasterisé', u2: 'Uncharted 2 : Among Thieves Remasterisé', u3: 'Uncharted 3 : L’Illusion de Drake Remasterisé' };

// Three game folders (dump and launcher copy), the port, and the shared launcher settings naming the dumps.
function reportedLayout(name) {
  const base = path.join(temp, name, 'Games');
  const dumps = {};
  const copies = {};
  for (const [game, slot] of [['u1', 1], ['u2', 0], ['u3', 3]]) {
    dumps[game] = fixture.makeGameDump(path.join(base, FOLDERS[game], 'Game'), {
      titleId: 'CUSA0232' + slot,
      title: TITLES[game],
      localTitle: LOCAL_TITLES[game],
      sets: [{ slot, npcommid: NP_IDS[game], title: TITLES[game] }],
    });
    copies[game] = fixture.makePort(path.join(base, FOLDERS[game], 'Launcher'), 'uncharted');
    fs.mkdirSync(path.join(copies[game], 'bin'), { recursive: true });
  }
  const port = fixture.makePort(path.join(base, 'uncharted-windows'), 'uncharted');
  fixture.settingsFile(appData, 'uncharted-launcher', { game_dir: '', game_dir_u1: dumps.u1, game_dir_u2: dumps.u2, game_dir_u3: dumps.u3, user_dir: '' });
  // The order of the reporter's Settings: the copies first, the port last.
  const folders = [copies.u3, copies.u1, copies.u2, port];
  return { port, copies, folders };
}

function libraryOf(folders) {
  fs.rmSync(path.join(userData, 'cache', 'ps4recomp'), { recursive: true, force: true });
  return achievements._internal.mergeWatchedFolders([], folders.map((folder) => ps4Recomp.scan(folder)));
}

const unlockIds = (record) => ps4Recomp.getAchievements(record.data).map((unlock) => unlock.id).sort((a, b) => a - b);

test('the copy of the port whose trophy logs hold the unlocks is the one in the library, not the first folder listed', () => {
  const { port, folders } = reportedLayout('played');
  fixture.write(path.join(port, 'user', 'trophy', `${NP_IDS.u1}.log`), '5 1796340921\n17 1796344173\n14 1796344443\n');
  fixture.write(path.join(port, 'user', 'trophy', `${NP_IDS.u2}.log`), '3 1796440000\n8 1796450000\n');

  const library = libraryOf(folders);
  assert.deepEqual(library.map((record) => record.appid).sort(), Object.values(NP_IDS).map((id) => `ps4recomp-${id}`));
  for (const record of library) assert.equal(record.data.installRoot, port, `${record.appid} comes from the port played`);
  const byId = Object.fromEntries(library.map((record) => [record.appid, unlockIds(record)]));
  assert.deepEqual(byId[`ps4recomp-${NP_IDS.u1}`], ['5', '14', '17']);
  assert.deepEqual(byId[`ps4recomp-${NP_IDS.u2}`], ['3', '8']);
  assert.deepEqual(byId[`ps4recomp-${NP_IDS.u3}`], []);
});

test("a game played from the copy in its own folder is read from there, and both copies' logs count", () => {
  const { port, copies, folders } = reportedLayout('both');
  const old = fixture.write(path.join(copies.u1, 'user', 'trophy', `${NP_IDS.u1}.log`), '1 1796000000\n');
  fs.utimesSync(old, new Date(2026, 0, 1), new Date(2026, 0, 1));
  fixture.write(path.join(port, 'user', 'trophy', `${NP_IDS.u1}.log`), '5 1796340921\n');
  fixture.write(path.join(copies.u2, 'bin', 'user', 'trophy', `${NP_IDS.u2}.log`), '3 1796440000\n');

  const library = Object.fromEntries(libraryOf(folders).map((record) => [record.appid, record]));
  const u1 = library[`ps4recomp-${NP_IDS.u1}`];
  assert.equal(u1.data.installRoot, port, 'the copy played last');
  assert.deepEqual(unlockIds(u1), ['1', '5'], 'an unlock kept only by the older copy still counts');
  const u2 = library[`ps4recomp-${NP_IDS.u2}`];
  assert.equal(u2.data.installRoot, copies.u2, "the game's own copy, its log under bin/user");
  assert.deepEqual(unlockIds(u2), ['3']);
});

test('a translated trophy list keeps its title and asks for covers under the English one', async () => {
  const { port, folders } = reportedLayout('covers');
  fixture.write(path.join(port, 'user', 'trophy', `${NP_IDS.u1}.log`), '5 1796340921\n');
  const record = libraryOf(folders).find((entry) => entry.appid === `ps4recomp-${NP_IDS.u1}`);
  const game = await ps4Recomp.getGameData(record.data, 'french');
  assert.equal(game.name, LOCAL_TITLES.u1, 'the title shown follows the language');
  assert.deepEqual(game.artTitles, [TITLES.u1]);
  const names = achievements._internal.artSearchNames({ appid: record.appid, source: ps4Recomp.SOURCE, system: game.system }, game.name, game.artTitles);
  assert.deepEqual(names, [TITLES.u1, LOCAL_TITLES.u1], 'the English title is asked first');
});
