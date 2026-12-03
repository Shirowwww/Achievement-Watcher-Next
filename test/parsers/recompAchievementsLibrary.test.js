'use strict';

/*
  A RecompLauncher game goes through the library's own reader table: its record becomes a game with
  the list's titles and the unlock store.json holds, under the PC Port badge of its console.
*/
const assert = require('node:assert/strict');
const Module = require('node:module');
const test = require('node:test');
const { makeTempDir } = require('../helpers/tempDir');
const { makeLauncher, unlock, memoryList } = require('../helpers/recompLauncher.js');

const realUserData = process.env.AW_USER_DATA;
process.env.AW_USER_DATA = makeTempDir('aw-recompach-userdata-');

const originalLoad = Module._load;
Module._load = function patchedLoad(request, parent, isMain) {
  if (request === 'electron') return { ipcRenderer: { sendSync: () => false, invoke: async () => null } };
  if (request === '@electron/remote' || request.startsWith('@electron/remote/')) return {};
  return originalLoad.call(this, request, parent, isMain);
};
const achievements = require('../../app/parser/achievements.js');
const gameIndex = require('../../app/parser/gameIndex.js');
const recomp = require('../../app/parser/recompAchievements.js');
const sourceIdentity = require('../../app/util/sourceIdentity.js');
const { platformGroupOf } = require('../../app/util/platformGroups.js');
achievements.initDebug({ isDev: false, userDataPath: makeTempDir('aw-recompach-logs-') });
test.after(() => {
  Module._load = originalLoad;
  if (realUserData === undefined) delete process.env.AW_USER_DATA;
  else process.env.AW_USER_DATA = realUserData;
});

const OPTION = { achievement: { lang: 'english', showHidden: true }, achievement_source: { pcports: true }, steam: {}, fastStart: true };

test('a RecompLauncher game reaches the library with its titles and unlocks', async () => {
  const launcher = makeLauncher(makeTempDir('aw-recompach-launcher-'));
  launcher.install('zelda64recomp', 'Zelda 64: Recompiled');
  launcher.list('zelda64recomp', memoryList('zelda64recomp', 'n64', [
    { id: 1, title: 'Deku Nut', description: 'Pick up a nut', points: 5 },
    { id: 2, title: 'Moon Fall', description: 'Stop the moon', points: 50, type: 'win' },
  ]));
  launcher.store.unlocks.push(unlock('zelda64recomp', 2, 1764300000));
  launcher.saveStore();

  const [record] = recomp.scan(launcher.where);
  const game = await achievements.getSavedAchievementsForAppid(OPTION, record, [record]);
  assert.equal(game.name, 'Zelda 64: Recompiled');
  assert.equal(game.source, 'RecompLauncher');
  assert.equal(game.installed, true);
  assert.equal(game.achievement.unlocked, 1);
  // The playtime seed takes the program its recomplauncher.json starts.
  assert.equal(gameIndex.get(record.appid).binary, 'zelda64recomp.exe');
  const byName = Object.fromEntries(game.achievement.list.map((a) => [a.name, a]));
  assert.equal(byName['1'].displayName, 'Deku Nut');
  assert.equal(Boolean(byName['1'].Achieved), false);
  assert.equal(byName['2'].Achieved, true);
  assert.equal(Number(byName['2'].UnlockTime), 1764300000);

  assert.equal(sourceIdentity.libraryBadgeOf(game.source), 'pcport');
  assert.equal(game.console, 'Nintendo 64');
  assert.equal(sourceIdentity.portIconFile(game.console), 'pcport.svg', 'a Nintendo 64 recomp wears the Nintendo logo');
  assert.equal(platformGroupOf('pcport', game.source).key, 'recomp');
});
