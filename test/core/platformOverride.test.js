'use strict';

// A platform picked by hand for a game: stored per appid, drives the badge, the filter and the stats.

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeTempDir } = require('../helpers/tempDir');

const appDir = path.join(__dirname, '..', '..', 'app');
const store = require(path.join(appDir, 'util', 'platformOverrideStore.js'));
const { PLATFORM_CHOICES, platformChoiceOf, platformGroupOf, platformImgOf } = require(path.join(appDir, 'util', 'platformGroups.js'));
const { matchesFilters } = require(path.join(appDir, 'util', 'libraryFilter.js'));
const { classify } = require(path.join(appDir, 'util', 'profileInventory.js'));

function freshStore() {
  const file = path.join(makeTempDir('aw-platform-'), 'cfg', store.FILE_NAME);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  store.setStoreFile(file);
  return file;
}

// The tile's group as app.js computes it: the badge kind and source, then the stored pick.
const groupOf = (game, kind) => platformGroupOf(kind, game.source, { override: platformChoiceOf(game, store.readAll()[String(game.appid)]) });
const logoOf = (game, override) => platformImgOf(platformChoiceOf(game, override));

// A Zelda recomp as RecompLauncher reports it, built anew as every scan does.
const scannedRecomp = () => ({ appid: 'recomp-zelda64', name: 'Zelda 64', source: 'RecompLauncher', console: 'Nintendo 64', achievement: { total: 0, unlocked: 0, list: [] } });

test('every store and console can be picked, each with its own group and badge', () => {
  assert.deepEqual([...PLATFORM_CHOICES], ['pc', 'steam', 'gog', 'epic', 'ubisoft', 'ea', 'socialclub', 'recomplauncher', 'xbox', 'playstation', 'nintendo', 'other']);
  const groups = PLATFORM_CHOICES.map((key) => platformGroupOf('empty', 'RecompLauncher', { override: key }));
  assert.deepEqual(groups.map((group) => group.key), [...PLATFORM_CHOICES]);
  const nintendo = groups.find((group) => group.key === 'nintendo');
  assert.equal(nintendo.img, 'pcport.svg', 'Nintendo wears the Nintendo logo');
  assert.equal(nintendo.label, 'Nintendo', 'every Nintendo console, not only the Switch');
  assert.equal(new Set(groups.map((group) => group.label)).size, groups.length);
});

test('a GOG copy no source names is a GOG game, until another platform is picked', () => {
  const game = { appid: 'manual-7', source: 'Manual', manual: true, gogCopy: true, achievement: { total: 0 } };
  const { key, img } = platformGroupOf('empty', game.source, { override: platformChoiceOf(game, null) });
  assert.deepEqual([key, img], ['gog', 'gog']);
  assert.equal(platformChoiceOf(game, 'steam'), 'steam');
  assert.equal(platformChoiceOf({ ...game, system: 'playstation' }, null), 'playstation');
  assert.equal(platformChoiceOf({ ...game, gogCopy: undefined }, null), '');
});

test('whatever RecompLauncher installed wears its logo and sits in its group, until another platform is picked', () => {
  const games = [
    scannedRecomp(),
    { source: 'PS4 Recomp', recompLauncher: true },
    { source: 'Unconfigured', recompLauncher: true, knownPort: 'dkb', platform: 'Nintendo Switch' },
    { source: 'Manual', manual: true, recompLauncher: true },
  ];
  for (const game of games) {
    assert.equal(logoOf(game, null), 'RecompLauncher', game.source);
    assert.equal(platformGroupOf('empty', game.source, { override: platformChoiceOf(game, null) }).key, 'recomplauncher', game.source);
    assert.equal(logoOf(game, 'playstation'), 'RPCS3 Emulator', game.source);
  }
  assert.equal(logoOf({ source: 'Manual', manual: true, system: 'nintendo', recompLauncher: true }, null), 'pcport.svg', 'the console set by hand');
  assert.equal(logoOf({ source: 'Unconfigured', knownPort: 'dkb', platform: 'Nintendo Switch' }, null), 'pcport.svg');
  assert.equal(logoOf({ source: 'PS4 Recomp' }, null), '', 'its source keeps its own logo');
  assert.equal(logoOf({ source: 'PC Port' }, 'recomplauncher'), 'RecompLauncher', 'picked by hand');
  assert.equal(groupOf({ source: 'PS4 Recomp' }, 'playstation').key, 'recomp', 'a port installed another way stays with the ports');
});

test('Nintendo and Other are translated like the manual add dialog', () => {
  const japanese = (key) => ({ 'dialogs.platform-nintendo': '任天堂', 'dialogs.manual-game-platform-other': 'その他' })[key] || '';
  assert.equal(platformGroupOf('steam', 'GBE Fork', { override: 'other', localeText: japanese }).label, 'その他');
  assert.equal(platformGroupOf('steam', 'GBE Fork', { override: 'nintendo', localeText: japanese }).label, '任天堂');
});

test('a game added by hand as a console game wears that console like a picked platform', () => {
  for (const system of ['playstation', 'xbox', 'nintendo']) {
    const manual = { appid: 'manual-1', source: 'Manual', manual: true, system, achievement: { total: 0 } };
    assert.equal(platformChoiceOf(manual, null), system);
    assert.equal(platformGroupOf('empty', 'Manual', { override: platformChoiceOf(manual, null) }).key, system);
  }
  const nintendo = platformGroupOf('empty', 'Manual', { override: platformChoiceOf({ manual: true, system: 'nintendo' }, null) });
  assert.equal(nintendo.img, 'pcport.svg', 'the Nintendo logo, not the file icon');
  assert.equal(platformChoiceOf({ manual: true, system: '' }, null), '', 'a PC entry keeps what was detected');
  assert.equal(platformChoiceOf({ manual: false, system: 'playstation' }, null), '', 'only games added by hand');
  assert.equal(platformChoiceOf({ manual: true, system: 'nintendo' }, 'steam'), 'steam', 'a picked platform wins');
});

test('a game read as Steam moves to the store picked for it', () => {
  freshStore();
  const game = { appid: '242050', source: 'GBE Fork' };
  assert.equal(groupOf(game, 'steam').key, 'steam');
  for (const [key, label] of [['gog', 'GOG'], ['epic', 'Epic Games'], ['ubisoft', 'Ubisoft Connect'], ['ea', 'EA'], ['socialclub', 'Social Club']]) {
    store.set(game.appid, key);
    assert.deepEqual([groupOf(game, 'steam').key, groupOf(game, 'steam').label], [key, label]);
  }
});

test('a picked console keeps the console its source names', () => {
  assert.equal(platformGroupOf('steam', 'ShadPS4 Emulator', { override: 'playstation' }).key, 'playstation-4');
  assert.equal(platformGroupOf('steam', 'Xenia Emulator', { override: 'playstation' }).key, 'playstation');
  assert.equal(platformGroupOf('steam', 'Xenia Emulator', { override: 'xbox' }).key, 'xbox-360');
});

test('a Nintendo Switch pick saved by an earlier build reads as Nintendo', () => {
  const file = freshStore();
  fs.writeFileSync(file, JSON.stringify({ 'recomp-zelda64': 'nintendo-switch' }));
  assert.equal(store.get('recomp-zelda64'), 'nintendo');
  assert.equal(groupOf(scannedRecomp(), 'empty').key, 'nintendo');
});

test('a picked platform moves the game to that group and into its filter', () => {
  freshStore();
  const game = scannedRecomp();
  assert.equal(groupOf(game, 'empty').key, 'recomplauncher');

  store.set(game.appid, 'nintendo');
  const platformOf = (candidate) => groupOf(candidate, 'empty').key;
  assert.equal(groupOf(game, 'empty').img, 'pcport.svg');
  assert.equal(matchesFilters(game, { platform: 'nintendo', platformOf }), true);
  assert.equal(matchesFilters(game, { platform: 'recomplauncher', platformOf }), false);
});

test('the pick survives a library reload and a rescan, keyed by appid', () => {
  const file = freshStore();
  store.set('recomp-zelda64', 'nintendo');
  // A reload reads the file again; a rescan hands over a brand new record.
  store.setStoreFile(null);
  store.setStoreFile(file);
  assert.equal(store.get('recomp-zelda64'), 'nintendo');
  assert.equal(groupOf(scannedRecomp(), 'empty').key, 'nintendo');
  assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), { 'recomp-zelda64': 'nintendo' });
});

test('Automatic removes the pick and the detected platform comes back', () => {
  freshStore();
  store.set('recomp-zelda64', 'playstation');
  store.set('480', 'steam');
  assert.equal(store.remove('recomp-zelda64'), true);
  assert.equal(store.remove('recomp-zelda64'), false);
  assert.equal(store.get('recomp-zelda64'), null);
  assert.equal(groupOf(scannedRecomp(), 'empty').key, 'recomplauncher');
  assert.equal(store.get('480'), 'steam', 'other games keep their pick');
});

test('an unknown platform is refused on write and ignored on read', () => {
  const file = freshStore();
  assert.throws(() => store.set('480', 'dreamcast'));
  assert.throws(() => store.set('', 'steam'));
  fs.writeFileSync(file, JSON.stringify({ 480: 'steam', 10: 'dreamcast', 20: 42 }));
  assert.deepEqual(store.readAll(), { 480: 'steam' });
});

test('a corrupt file is moved aside instead of being overwritten with one pick', () => {
  const file = freshStore();
  fs.writeFileSync(file, '{ not json');
  assert.deepEqual(store.readAll(), {});
  assert.equal(fs.existsSync(file), false);
  store.set('480', 'steam');
  assert.deepEqual(store.readAll(), { 480: 'steam' });
});

test('the pick is grouping only: the game record and its achievements are left as read', () => {
  freshStore();
  const game = { ...scannedRecomp(), achievement: { total: 2, unlocked: 1, list: [{ name: 'A', achieved: 1 }, { name: 'B', achieved: 0 }] } };
  const before = structuredClone(game);
  store.set(game.appid, 'xbox');
  assert.equal(groupOf(game, 'pcport').key, 'xbox');
  assert.deepEqual(game, before);
  // Nothing that reads achievements, checks Game Health or notifies knows about the pick.
  const readers = ['parser', path.join('..', 'watchdog')];
  for (const folder of readers) {
    const root = path.join(appDir, folder);
    const hits = fs
      .readdirSync(root, { recursive: true })
      .filter((name) => name.endsWith('.js') && !name.includes('node_modules'))
      .filter((name) => fs.readFileSync(path.join(root, name), 'utf8').includes('platformOverride'));
    assert.deepEqual(hits, [], folder);
  }
});

test('the picks travel in a profile backup with the other overrides', () => {
  assert.equal(classify(`cfg/${store.FILE_NAME}`).include, true);
});
