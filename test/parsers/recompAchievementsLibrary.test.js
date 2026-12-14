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
const recompArt = require('../../app/parser/recompAchievementArt.js');
const sourceIdentity = require('../../app/util/sourceIdentity.js');
const { platformGroupOf } = require('../../app/util/platformGroups.js');
const artFixture = require('../helpers/recompArt.js');
achievements.initDebug({ isDev: false, userDataPath: makeTempDir('aw-recompach-logs-') });
// Reading a game starts fetching its pictures: no test here reaches the real network.
recompArt.setNetwork(artFixture.fakeNetwork({ offline: true }).network);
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

async function settled() {
  const started = Date.now();
  while (recomp.artPending() && Date.now() - started < 5000) await new Promise((resolve) => setTimeout(resolve, 20));
  return !recomp.artPending();
}

test('a library read fetches the pictures in the background, the next read shows them', async (t) => {
  const fake = artFixture.fakeNetwork();
  recompArt.setNetwork(fake.network);
  t.after(() => recompArt.setNetwork(artFixture.fakeNetwork({ offline: true }).network));
  const launcher = makeLauncher(makeTempDir('aw-recompach-art-'));
  launcher.install(artFixture.COLLECTION, 'UCMR: Uncharted Multiplayer Resurrected');
  launcher.list(artFixture.COLLECTION, artFixture.collectionList());
  launcher.saveStore();
  const [record] = recomp.scan(launcher.where);

  const first = await achievements.getSavedAchievementsForAppid(OPTION, record, [record]);
  assert.ok(first.achievement.list.every((entry) => !entry.icon), 'the read itself never waits on the network');
  assert.ok(await settled(), 'the background fetch ends');
  assert.ok(achievements.backgroundWorkPending() === false);

  const next = await achievements.getSavedAchievementsForAppid(OPTION, record, [record]);
  const byName = Object.fromEntries(next.achievement.list.map((entry) => [entry.name, entry]));
  assert.match(byName['201'].icon, /^file:\/\/\/.+\/exo-[0-9a-f]{16}\.png$/);
  assert.match(next.img.icon, /^file:\/\/\/.+\/game-[0-9a-f]{16}\.png$/);
  assert.equal(byName['204'].icon, next.img.icon);
  assert.equal(byName['201'].icongray, byName['201'].icon, 'a locked achievement shows its picture greyed');
});
