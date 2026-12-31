'use strict';

/*
  RecompLauncher's own achievements, read from a fake launcher data folder in the shapes its source
  writes: the unlocks, the list's titles, the game linked to its install, and the recomp a console
  reader already reads kept to that reader.
*/
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const recomp = require('../../app/parser/recompAchievements.js');
const x360 = require('../../app/parser/x360Recomp.js');
const { makeLauncher, unlock, memoryList, write } = require('../helpers/recompLauncher.js');

function tempDir(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'aw-recomplauncher-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}

const MARIO = memoryList('supermarioworldrecomp', 'snes', [
  { id: 1, title: 'Feather Light', description: 'Get a cape', points: 5, type: 'progression', trigger: '0xH0019=2' },
  { id: 2, title: 'Castle Crasher', description: 'Beat the final boss', points: 50, type: 'win', event: 'beat_bowser' },
]);

test('an installed recomp lists its achievements, with what is unlocked and when', async (t) => {
  const launcher = makeLauncher(tempDir(t));
  const root = launcher.install('supermarioworldrecomp', 'Super Mario World Recomp');
  launcher.list('supermarioworldrecomp', MARIO);
  launcher.store.unlocks.push(unlock('supermarioworldrecomp', 1, 1764000000), unlock('supermarioworldrecomp', 2, 1764000500, { test: true }));
  launcher.saveStore();

  const [record] = recomp.scan(launcher.where);
  assert.equal(record.appid, 'recomplauncher-supermarioworldrecomp');
  assert.equal(record.source, 'RecompLauncher');
  assert.equal(record.data.installRoot, root);
  assert.equal(record.data.gameDir, root, 'the install is claimed, so no second "unconfigured" tile');
  assert.equal(record.data.trustedInstalled, true);
  assert.equal(record.data.console, 'SNES/Super Famicom');

  const game = await recomp.getGameData(record.data);
  assert.equal(game.name, 'Super Mario World Recomp');
  assert.equal(game.console, 'SNES/Super Famicom');
  assert.deepEqual(
    game.achievement.list.map((a) => [a.name, a.displayName, a.description]),
    [
      ['1', 'Feather Light', 'Get a cape'],
      ['2', 'Castle Crasher', 'Beat the final boss'],
    ]
  );
  assert.deepEqual(game.achievement.list.map((a) => a.role), ['progression', 'win_condition'], "the list's own tags, whatever the spelling");
  assert.deepEqual(recomp.getAchievements(record.data), [{ id: '1', achieved: true, earned_time: 1764000000 }], "a maker's test unlock is not the player's");
});

test("an achievement's points give its grade, never platinum, and none without points", async (t) => {
  const launcher = makeLauncher(tempDir(t));
  launcher.install('gradedgame', 'Graded');
  const rows = [5, 10, 25, 50, 100, '25', 0, undefined, 'x'].map((points, index) => ({ id: index + 1, title: `A${index}`, points, percent: 0.2 }));
  launcher.list('gradedgame', memoryList('gradedgame', 'switch', rows));
  launcher.saveStore();
  const [record] = recomp.scan(launcher.where);
  const { list } = (await recomp.getGameData(record.data)).achievement;
  assert.deepEqual(list.map((a) => a.type), ['B', 'B', 'S', 'G', 'G', 'S', undefined, undefined, undefined]);
  assert.equal('type' in list[7], false, 'a list without points reads as before');
});

test("a developer's list wins over the website's, as in the launcher", async (t) => {
  const launcher = makeLauncher(tempDir(t));
  launcher.install('zelda64recomp', 'Zelda 64: Recompiled');
  launcher.list('zelda64recomp', memoryList('zelda64recomp', 'n64', [{ id: 1, title: 'Website', points: 5 }]));
  launcher.list('zelda64recomp', memoryList('zelda64recomp', 'n64', [{ id: 1, title: 'Draft', points: 5 }]), 'dev-lists');
  launcher.saveStore();
  const [record] = recomp.scan(launcher.where);
  assert.equal((await recomp.getGameData(record.data)).achievement.list[0].displayName, 'Draft');
});

test("a native Xbox 360 list takes its titles from the names the game's runtime sent", async (t) => {
  const launcher = makeLauncher(tempDir(t));
  launcher.install('rexhopper', 'Hopper');
  launcher.list('rexhopper', { format: 1, game: 'rexhopper', source: 'native', console: 'x360' });
  launcher.store.native.rexhopper = [
    { id: 3, title: 'First Jump', description: 'Jump once', gamerscore: 10 },
    { id: 7, title: 'Last Jump', description: 'Jump last', gamerscore: 30 },
  ];
  launcher.store.unlocks.push(unlock('rexhopper', 7, 1764100000, { source: 'native' }));
  launcher.saveStore();
  const [record] = recomp.scan(launcher.where);
  const game = await recomp.getGameData(record.data);
  assert.equal(game.console, 'Xbox 360');
  assert.deepEqual(game.achievement.list.map((a) => [a.name, a.displayName]), [['3', 'First Jump'], ['7', 'Last Jump']]);
  assert.deepEqual(recomp.getAchievements(record.data), [{ id: '7', achieved: true, earned_time: 1764100000 }]);
});

test('one game of a recomp holding several, and a copy the player added, find their install', (t) => {
  const launcher = makeLauncher(tempDir(t));
  const kart = launcher.install('kartpack', 'Kart Pack', { manifest: { games: [{ id: 'kart2', name: 'Kart Racer 2' }] } });
  const fork = launcher.install('myfork', 'My Fork');
  launcher.list('kartpack--kart2', memoryList('kartpack--kart2', 'n64', [{ id: 1, title: 'Lap', points: 5 }]));
  launcher.list('listedgame', memoryList('listedgame', 'psx', [{ id: 1, title: 'Start', points: 5 }]));
  launcher.store.alias.myfork = 'listedgame';
  launcher.saveStore();

  const byId = Object.fromEntries(recomp.scan(launcher.where).map((r) => [r.data.game, r.data]));
  assert.equal(byId['kartpack--kart2'].installRoot, kart);
  assert.equal(byId['kartpack--kart2'].name, 'Kart Racer 2');
  assert.equal(byId.listedgame.installRoot, fork);
  assert.equal(byId.listedgame.name, 'My Fork');
  assert.equal(byId.listedgame.console, 'PlayStation');
});

test('a list without install or unlock is no game, an unlock without install still is', (t) => {
  const launcher = makeLauncher(tempDir(t));
  launcher.list('removedgame', memoryList('removedgame', 'n64', [{ id: 1, title: 'A', points: 5 }]));
  launcher.list('playedelsewhere', memoryList('playedelsewhere', 'gba', [{ id: 1, title: 'B', points: 5 }]));
  launcher.store.unlocks.push(unlock('playedelsewhere', 1, 1764200000));
  // Unlocks with no list and no runtime names: no titles, nothing worth a tile.
  launcher.store.unlocks.push(unlock('nolist', 4, 1764200000));
  launcher.saveStore();
  const records = recomp.scan(launcher.where);
  assert.deepEqual(records.map((r) => [r.data.game, r.data.installRoot]), [['playedelsewhere', '']]);
  assert.equal(records[0].data.trustedInstalled, undefined);
});

test('a missing, damaged or foreign store and damaged lists are skipped, never thrown', async (t) => {
  const launcher = makeLauncher(tempDir(t));
  launcher.install('supermarioworldrecomp', 'Super Mario World Recomp');
  launcher.list('supermarioworldrecomp', MARIO);
  assert.deepEqual(recomp.scan(launcher.where).map((r) => r.data.game), ['supermarioworldrecomp'], 'no store.json yet: the installed game, nothing unlocked');
  assert.deepEqual(recomp.getAchievements(recomp.scan(launcher.where)[0].data), []);

  launcher.rawStore('{"unlocks": [ {"game": "supermar');
  assert.deepEqual(recomp.scan(launcher.where), []);
  launcher.rawStore('[1, 2, 3]');
  assert.deepEqual(recomp.scan(launcher.where), []);

  launcher.store.unlocks.push({ game: 'supermarioworldrecomp', id: 'x' }, 'junk', unlock('supermarioworldrecomp', 2, '1764000000'));
  launcher.saveStore();
  write(path.join(launcher.dataDir, 'achievements', 'lists', 'broken.json'), '{ not json');
  launcher.list('nonumbers', memoryList('nonumbers', 'n64', [{ title: 'no id' }, 'junk']));
  launcher.install('nonumbers', 'No Numbers');
  const records = recomp.scan(launcher.where);
  assert.deepEqual(records.map((r) => r.data.game), ['supermarioworldrecomp', 'nonumbers'], 'an install whose list is unusable is a game without achievements');
  assert.deepEqual(recomp.getAchievements(records[0].data), [{ id: '2', achieved: true, earned_time: 1764000000 }]);
  assert.equal((await recomp.getGameData(records[1].data)).achievement.total, 0);
});

test('a recomp an Xbox 360 reader already reads from its own files is not listed twice', (t) => {
  const launcher = makeLauncher(tempDir(t));
  const root = launcher.install('rexhopper', 'Hopper', {
    files: { 'content/achievements/4D5307E6.toml': '[unlocked.7]\nfiletime = 134329715212621157\n' },
  });
  launcher.install('supermarioworldrecomp', 'Super Mario World Recomp');
  launcher.list('rexhopper', { format: 1, game: 'rexhopper', source: 'native', console: 'x360' });
  launcher.list('supermarioworldrecomp', MARIO);
  launcher.store.native.rexhopper = [{ id: 7, title: 'Last Jump', description: '', gamerscore: 30 }];
  launcher.store.unlocks.push(unlock('rexhopper', 7, 1764100000, { source: 'native' }));
  launcher.saveStore();

  const native = x360.scan(root);
  assert.equal(native.length, 1, 'the console reader finds the recomp in its install');
  const kept = recomp.withoutNativeDuplicates(recomp.scan(launcher.where), native);
  assert.deepEqual(kept.map((r) => r.data.game), ['supermarioworldrecomp']);
  // With that reader switched off, the launcher's store is what is left to read it.
  assert.equal(recomp.withoutNativeDuplicates(recomp.scan(launcher.where), []).length, 2);
});

test("the launcher's copy is noted on the one game its install holds, and on none when several share it", (t) => {
  const launcher = makeLauncher(tempDir(t));
  const root = launcher.install('rexhopper', 'Hopper');
  launcher.list('rexhopper', { format: 1, game: 'rexhopper', source: 'native', console: 'x360' });
  launcher.store.native.rexhopper = [{ id: 7, title: 'Last Jump', description: '', gamerscore: 30 }];
  launcher.saveStore();
  const records = recomp.scan(launcher.where);
  const native = (appid, gameDir) => ({ appid, source: 'Xbox 360 Recomp', data: { type: 'x360recomp', gameDir } });
  const other = { appid: '480', source: 'Goldberg', data: { type: 'file', path: root } };

  const [linked, untouched] = recomp.withLauncherCopies([native('x360-1', root), other], records);
  assert.deepEqual(linked.data.launcherCopy, { dataDir: launcher.dataDir, game: 'rexhopper' });
  assert.equal(untouched, other);

  const oneOfSeveral = records.map((record) => ({ ...record, data: { ...record.data, game: 'rexhopper--two' } }));
  assert.ok(!recomp.withLauncherCopies([native('x360-1', root)], oneOfSeveral)[0].data.launcherCopy, 'the list of another game of the install');

  const shared = recomp.withLauncherCopies([native('x360-1', root), native('x360-2', path.join(root, 'two'))], records);
  assert.ok(shared.every((record) => !record.data.launcherCopy));
  assert.ok(!recomp.withLauncherCopies([native('x360-3', path.join(root, '..', 'elsewhere'))], records)[0].data.launcherCopy);
});

test("the launcher's unlocks are named as the game's own list names them, or left out", (t) => {
  const launcher = makeLauncher(tempDir(t));
  const copy = (game) => ({ dataDir: launcher.dataDir, game });
  const names = (game, list, options) => recomp.copiedUnlocks(copy(game), list, options).map(({ name }) => name);
  const add = (game, ...ids) => ids.forEach((id) => launcher.store.unlocks.push(unlock(game, id, 1764000000 + id)));

  // A port that names its events: the title may differ, the event is what its own file holds.
  launcher.list('port', memoryList('port', 'switch', [
    { id: 1, title: 'Out of the shrine', event: 'leave_shrine' },
    { id: 2, title: 'Champion', event: 'gone_since' },
    { id: 3, title: 'Twice', event: '' },
    { id: 4, title: 'Unknown' },
  ]));
  add('port', 1, 2, 3, 4);
  const port = [
    { name: 'leave_shrine', displayName: 'Leave the shrine' },
    { name: 'champion', displayName: 'Champion!' },
    { name: 'a', displayName: 'Twice' },
    { name: 'b', displayName: 'Twice' },
    { name: '4', displayName: 'Something else' },
  ];

  // A console's own list: its ids, or `native` when the launcher's list numbers them otherwise.
  launcher.store.native.console = [{ id: 7, title: 'Last Jump' }];
  add('console', 7, 100001);
  launcher.list('renumbered', { format: 1, game: 'renumbered', source: 'native', console: 'ps3', achievements: [{ id: 50, native: 7, title: 'Last Jump' }, { id: 100001, title: 'Made up' }] });
  add('renumbered', 50, 100001);
  launcher.list('website', memoryList('website', 'x360', [{ id: 7, title: 'Not that one' }]));
  add('website', 7);
  launcher.saveStore();

  assert.deepEqual(names('port', port, { consoleIds: false }), ['leave_shrine', 'champion']);
  const list = [{ name: 7, displayName: 'Dernier saut' }, { name: 100001, displayName: 'Autre' }];
  assert.deepEqual(names('console', list), ['7']);
  assert.deepEqual(names('renumbered', list), ['7']);
  assert.deepEqual(names('website', list), [], "a website list's own numbers are not the console's");
});

test('only store.json and its temporary copy count as a change', () => {
  assert.ok(recomp.isStoreName('store.json'));
  assert.ok(recomp.isStoreName(path.join('x', 'store.json.tmp')));
  assert.ok(!recomp.isStoreName('status.json'));
  assert.ok(!recomp.isStoreName('store.json.broken-1764000000'));
});
