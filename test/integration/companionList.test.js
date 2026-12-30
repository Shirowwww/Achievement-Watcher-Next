'use strict';

/*
  A companion program writes its unlocks in the RUNE save layout under a number of its own and
  leaves its list beside them: the library and the Watchdog both use that list, in every language,
  and never ask Steam about the number.
*/

require('../helpers/offline.js');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { libraryScan, unlockedOf } = require('../helpers/libraryScan.js');

const library = libraryScan('companion');
const companionList = require('../../app/parser/companionList.js');
const { companionGame } = require('../../watchdog/util/companionGame.js');
const monitor = require('../../watchdog/monitor.js');
const { resetActionFor } = require('../../app/util/achievementResetTargets.js');

const T0 = 1766300000;
const RUNE = path.join(library.temp, 'Public', 'Documents', 'Steam', 'RUNE');
const LIST = [
  { name: 'Well, a "fine" start', displayName: 'A <b>fine</b> start', description: 'Begin', hidden: 0, icon: 'https://example.com/a.png', icongray: 'https://example.com/a.png', type: 'B', category: 'Story' },
  { name: 'Every shrine', displayName: 'Every shrine', description: 'Finish them all', hidden: '1', icon: 'art/shrine.png', icongray: '', type: 'g' },
  { name: 'Champion', displayName: 'Champion', description: 'Do it all', hidden: 0, icon: 'http://example.com/c.png', icongray: 'http://example.com/c.png', type: 'P' },
];
const listOf = (id, changes = {}) => ({ name: 'Invented Quest', appid: id, img: { header: 'https://example.com/h.jpg', icon: 'https://example.com/i.png' }, achievement: { total: 99, list: LIST }, ...changes });

function iniOf(unlocks) {
  return ['[SteamAchievements]', ...unlocks.map(([name], i) => `${String(i).padStart(5, '0')}=${name}`), `Count=${unlocks.length}`, '', ...unlocks.flatMap(([name, time]) => [`[${name}]`, 'Achieved=1', 'CurProgress=0', 'MaxProgress=0', `UnlockTime=${time}`, ''])].join('\r\n');
}

function save(id, list, unlocks = [[LIST[0].name, T0]]) {
  const dir = path.join(RUNE, id);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'achievements.ini'), iniOf(unlocks));
  if (list !== undefined) fs.writeFileSync(path.join(dir, companionList.LIST_FILE), typeof list === 'string' ? list : JSON.stringify(list));
  return dir;
}

const SOURCES = { steamEmu: true, importCache: true };
const find = (games, id) => games.filter((game) => [id, `companion-${id}`].includes(String(game.appid)));

test('the list beside the save is used in every language, with its unlocks, and nothing is asked of Steam', async () => {
  const dir = save('990000001', listOf('990000001'));
  for (const lang of ['english', 'french']) {
    const games = find(await library.scan(SOURCES, { lang }), '990000001');
    assert.equal(games.length, 1, lang);
    const [game] = games;
    assert.deepEqual([game.appid, game.name, game.source, game.achievement.total], ['companion-990000001', 'Invented Quest', 'Companion list', 3]);
    assert.deepEqual(unlockedOf(game), [LIST[0].name]);
    assert.equal(game.achievement.list.find((a) => a.Achieved == 1).UnlockTime, T0);
    assert.deepEqual(game.achievement.list.map((a) => a.type), ['B', 'G', 'P']);
  }
  assert.deepEqual(unlockedOf(await library.overlayGame(SOURCES, 'companion-990000001', 'french')), [LIST[0].name], 'the in-game overlay agrees');
  assert.deepEqual(library.askedForGames(), []);
  assert.deepEqual(fs.readdirSync(dir).sort(), ['achievements.ini', companionList.LIST_FILE].sort(), 'nothing is written beside the save');
});

test('a newer list replaces what was shown, over any cached schema; a broken one keeps the last good copy', async () => {
  const id = '990000002';
  const cached = path.join(library.userData, 'steam_cache', 'schema', 'english', `${id}.db`);
  fs.mkdirSync(path.dirname(cached), { recursive: true });
  fs.writeFileSync(cached, JSON.stringify(listOf(id, { name: 'Old cached name' })));
  const dir = save(id, listOf(id));
  assert.equal(find(await library.scan(SOURCES), id)[0].name, 'Invented Quest');
  save(id, listOf(id, { name: 'Renamed Quest' }));
  assert.deepEqual(find(await library.scan(SOURCES), id).map((game) => game.name), ['Renamed Quest']);
  save(id, '{"name": "Rena');
  assert.deepEqual(find(await library.scan(SOURCES), id).map((game) => [game.name, unlockedOf(game).length]), [['Renamed Quest', 1]]);
  assert.equal(companionGame(dir, 'french').name, 'Renamed Quest', 'the Watchdog falls back on the same copy');
  assert.equal(JSON.parse(fs.readFileSync(cached, 'utf8')).name, 'Old cached name', 'the cached schema is left alone');
  assert.deepEqual(library.askedForGames(), []);
});

test('a list added to a game already shown makes the next scan start over', async () => {
  const id = '990000006';
  const dir = save(id);
  await library.scan(SOURCES);
  assert.equal(library.unchangedSinceScan(), true);
  fs.writeFileSync(path.join(dir, companionList.LIST_FILE), JSON.stringify(listOf(id)));
  assert.equal(library.unchangedSinceScan(), false);
});

test('without the list file, a .db dropped in the cache works as before', async () => {
  const id = '990000003';
  fs.writeFileSync(path.join(library.userData, 'steam_cache', 'schema', 'english', `${id}.db`), JSON.stringify(listOf(id, { binary: null })));
  save(id);
  const [game] = find(await library.scan(SOURCES), id);
  assert.deepEqual([String(game.appid), game.source, unlockedOf(game).length], [id, 'Rune', 1]);
});

test('the list is third-party data: bounded, typed, and only safe pictures', () => {
  const dir = save('990000004', listOf('990000004'));
  fs.mkdirSync(path.join(dir, 'art'));
  fs.writeFileSync(path.join(dir, 'art', 'shrine.png'), 'x');
  fs.writeFileSync(path.join(RUNE, 'outside.png'), 'x');
  const read = (changes) => (save('990000004', typeof changes === 'string' ? changes : listOf('990000004', changes)), companionList.readList(dir));
  assert.match(read({}).achievement.list[1].icon, /^file:.*shrine\.png$/);
  assert.equal(read({}).achievement.list[1].hidden, 1);
  const icons = ['../outside.png', 'javascript:alert(1)', 'data:image/png;base64,AA', 'file:///C:/x.png', 'C:\\x.png', '\\\\host\\x.png', '//host/x.png', 'art/shrine.exe', 'https://user:pw@example.com/a.png', 7];
  const unsafe = read({ achievement: { list: icons.map((icon, i) => ({ name: `a${i}`, icon })) } });
  assert.deepEqual(unsafe.achievement.list.map((a) => a.icon), icons.map(() => ''));
  const odd = read({ achievement: { list: [null, 'x', { name: '' }, { name: 'ok', displayName: {}, description: 'd'.repeat(9000), type: 'X' }, { name: 'ok' }] } });
  assert.deepEqual([odd.achievement.total, odd.achievement.list[0].displayName, odd.achievement.list[0].description.length, 'type' in odd.achievement.list[0]], [1, 'ok', 1024, false]);
  for (const bad of ['', '[]', 'null', '{}', JSON.stringify(listOf('111')), `"${'x'.repeat(9 * 1024 * 1024)}"`]) assert.equal(read(bad), null, bad.slice(0, 20));
});

test('a file change in the save folder gives the Watchdog the companion game and its unlocks', async () => {
  const id = '990000005';
  const dir = save(id, listOf(id), [[LIST[0].name, T0], [LIST[2].name, T0 + 5]]);
  const game = companionGame(dir, 'french');
  assert.deepEqual([game.appid, game.name, game.source, game.img.header], [`companion-${id}`, 'Invented Quest', 'Companion list', 'https://example.com/h.jpg']);
  const parsed = await monitor.parse(path.join(dir, 'achievements.ini'), { source: game.source, schema: game.achievement.list });
  assert.deepEqual(parsed.filter((a) => a.Achieved).map((a) => game.achievement.list.find((entry) => entry.name === a.name).displayName).sort(), ['A <b>fine</b> start', 'Champion']);
  assert.equal(companionGame(path.join(dir, 'Stats'), 'english').appid, `companion-${id}`, 'a save one folder below its number');
  assert.equal(companionGame(path.join(RUNE, '990000003'), 'english'), null, 'no list: the usual path');

  const watchdog = fs.readFileSync(path.join(__dirname, '..', '..', 'watchdog', 'watchdog.js'), 'utf8');
  assert.match(watchdog, /companionGame\(filePath\.dir, self\.options\.achievement\.lang\);\s+if \(companion\) appID = companion\.appid;/);
});

test('a reset acts on the save, never on the list', () => {
  const dir = path.join(RUNE, '990000005');
  assert.equal(resetActionFor(companionList.LIST_FILE, companionList.SOURCE, dir), null);
  assert.equal(resetActionFor('achievements.ini', companionList.SOURCE, dir), resetActionFor('achievements.ini', 'Rune', dir));
  assert.ok(resetActionFor('achievements.ini', companionList.SOURCE, dir));
});
