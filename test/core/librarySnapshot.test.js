'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { makeTempDir } = require('../helpers/tempDir');

const snapshot = require('../../app/util/librarySnapshot.js');

function game(appid, name = `Game ${appid}`) {
  return {
    appid: String(appid),
    name,
    img: { header: `file:///covers/${appid}.jpg`, portrait: '' },
    achievement: { total: 1, unlocked: 0, list: [{ name: 'FIRST', Achieved: 0, UnlockTime: 0 }] },
  };
}

test('the last complete library is available before discovery and preserves achievement state', () => {
  const userData = makeTempDir('aw-library-snapshot-');
  const config = {
    achievement: { lang: 'english', showHidden: false, mergeDuplicate: true, hideZero: false },
    achievement_source: { steamEmu: true },
  };

  assert.equal(snapshot.write(userData, config, [game(10), game(20)]), 2);
  assert.deepEqual(snapshot.read(userData, config), [game(10), game(20)]);
});

test('a snapshot from a different library configuration is not painted', () => {
  const userData = makeTempDir('aw-library-snapshot-config-');
  const first = { achievement: { lang: 'english', hideZero: false }, achievement_source: { steamEmu: true } };
  const changed = { achievement: { lang: 'french', hideZero: false }, achievement_source: { steamEmu: true } };

  snapshot.write(userData, first, [game(10)]);
  assert.deepEqual(snapshot.read(userData, changed), []);
});

test('partial and corrupt snapshots fail closed', () => {
  const userData = makeTempDir('aw-library-snapshot-corrupt-');
  const config = { achievement: { lang: 'english' }, achievement_source: {} };
  const file = snapshot.snapshotFile(userData);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, '{broken', 'utf8');
  assert.deepEqual(snapshot.read(userData, config), []);

  fs.writeFileSync(
    file,
    JSON.stringify({ format: 1, configKey: snapshot.configKey(config), games: [{ appid: '1', name: 'No data' }] }),
    'utf8'
  );
  assert.deepEqual(snapshot.read(userData, config), []);
});

test('a failed fresh enrichment keeps complete known achievement state and artwork', () => {
  const known = game(10, 'Known title');
  const provisional = {
    ...game(10, '10'),
    nameUnresolved: true,
    provisional: true,
    installed: true,
    img: { header: '', portrait: 'file:///covers/new-portrait.jpg' },
    achievement: { total: 0, unlocked: 0, list: [] },
  };

  const merged = snapshot.mergeKnownGame(provisional, known);
  assert.equal(merged.name, 'Known title');
  assert.equal(merged.achievement.total, 1);
  assert.equal(merged.img.header, 'file:///covers/10.jpg');
  assert.equal(merged.img.portrait, 'file:///covers/new-portrait.jpg');
  assert.equal(merged.installed, true);
  assert.equal(merged.provisional, true);
});

test('what a library may be reused for is stored beside it, and survives the round trip', () => {
  const userData = makeTempDir('aw-library-snapshot-reuse-');
  const config = { achievement: { lang: 'english' }, achievement_source: { steamEmu: true } };
  const fingerprint = { dirs: [['C:/games', 12]], files: [['C:/games/480/achievements.json', 34]] };

  snapshot.write(userData, config, [game(10)], { appVersion: '3.10.3', fingerprint, discoveredAppids: [10, '20'] });

  const entry = snapshot.readEntry(userData, config);
  assert.deepEqual(entry.games, [game(10)]);
  assert.deepEqual(entry.fingerprint, fingerprint);
  assert.equal(entry.appVersion, '3.10.3');
  assert.deepEqual(entry.discoveredAppids, ['10', '20']);
  assert.ok(entry.savedAt > 0);
});

// Reloading one undescribed game rewrites the library, but must not extend how long it may be reused.
test('a library rewritten after a partial reload keeps the time of the scan that built it', () => {
  const userData = makeTempDir('aw-library-snapshot-kept-');
  const config = { achievement: { lang: 'english' }, achievement_source: {} };
  const builtAt = Date.now() - 2 * 60 * 60 * 1000;

  snapshot.write(userData, config, [game(10)], { appVersion: '3.12.4', savedAt: builtAt });

  assert.equal(snapshot.readEntry(userData, config).savedAt, builtAt);
});

test('a library saved without reuse metadata still paints but carries nothing to reuse', () => {
  const userData = makeTempDir('aw-library-snapshot-bare-');
  const config = { achievement: { lang: 'english' }, achievement_source: {} };

  snapshot.write(userData, config, [game(10)]);

  const entry = snapshot.readEntry(userData, config);
  assert.deepEqual(entry.games, [game(10)]);
  assert.equal(entry.fingerprint, null);
  assert.equal(entry.appVersion, '');
});

test('a library written by an older format is ignored entirely', () => {
  const userData = makeTempDir('aw-library-snapshot-format-');
  const config = { achievement: { lang: 'english' }, achievement_source: {} };
  const file = snapshot.snapshotFile(userData);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(
    file,
    JSON.stringify({ format: 1, configKey: snapshot.configKey(config), savedAt: Date.now(), games: [game(10)] }),
    'utf8'
  );

  assert.equal(snapshot.readEntry(userData, config), null);
  assert.deepEqual(snapshot.read(userData, config), []);
});

// #269: the window stores a megabytes-large library after every scan; it no longer waits on the disk.
test('the asynchronous write stores the same library, the last of overlapping writes wins', async () => {
  const userData = makeTempDir('aw-library-snapshot-async-');
  const config = { achievement: { lang: 'english', hideZero: false }, achievement_source: { steamEmu: true } };
  const pending = snapshot.writeAsync(userData, config, [game(10)], { appVersion: '3.13.0' });
  assert.ok(pending instanceof Promise);
  const later = snapshot.writeAsync(userData, config, [game(10), game(20)], { appVersion: '3.13.0' });
  assert.deepEqual(await Promise.all([pending, later]), [1, 2]);
  assert.deepEqual(snapshot.read(userData, config), [game(10), game(20)]);
  assert.equal(snapshot.readEntry(userData, config).appVersion, '3.13.0');
  const dir = path.dirname(snapshot.snapshotFile(userData));
  assert.deepEqual(fs.readdirSync(dir), ['library.json'], 'no temporary file is left behind');
});

test('changing a stored game never brings back the library a scan is replacing', async () => {
  const userData = makeTempDir('aw-library-snapshot-update-');
  const config = { achievement: { lang: 'english' }, achievement_source: {} };
  await snapshot.writeAsync(userData, config, [game(10)]);
  const rename = (entry) => {
    if (entry.appid === '10') entry.name = 'Renamed';
  };

  const first = snapshot.writeAsync(userData, config, [game(10), game(20)]);
  const updated = snapshot.updateGames(userData, config, rename);
  const second = snapshot.writeAsync(userData, config, [game(10), game(20), game(30)]);
  await Promise.all([first, updated, second]);

  assert.deepEqual(snapshot.read(userData, config), [game(10, 'Renamed'), game(20), game(30)]);
});

test('the half-written library of an app killed while saving goes at the next save', async () => {
  const userData = makeTempDir('aw-library-snapshot-killed-');
  const config = { achievement: { lang: 'english' }, achievement_source: {} };
  const folder = path.dirname(snapshot.snapshotFile(userData));
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, '.library.json.55452.tmp'), '{"format":2,"games":[');

  await snapshot.writeAsync(userData, config, [game(10)]);

  assert.deepEqual(fs.readdirSync(folder), ['library.json']);
});

test('saving the settings does not lose the stored library at the next start', () => {
  // The settings window holds a level as text and the file gives it back as a number, in another order.
  const root = makeTempDir('aw-library-types-');
  const saved = { achievement: { lang: 'english' }, achievement_source: { legitSteam: 0, steamHiddenLibraries: ['D:\\X'], ubisoftOfficial: '3' }, steam: { main: '0' } };
  const reread = { achievement: { lang: 'english' }, achievement_source: { legitSteam: '0', ubisoftOfficial: 3, steamHiddenLibraries: ['D:\\X'] }, steam: { main: '0' } };
  snapshot.write(root, saved, [game('10', 'Ten')], {});

  assert.equal(snapshot.read(root, reread).length, 1);
  const off = { ...reread, achievement_source: { ...reread.achievement_source, ubisoftOfficial: 0 } };
  assert.equal(snapshot.read(root, off).length, 0, 'a source really switched off still counts');
  const hidden = { ...reread, achievement_source: { ...reread.achievement_source, steamHiddenLibraries: [] } };
  assert.equal(snapshot.read(root, hidden).length, 0, 'so does a Steam library shown again');
});

test('a library stored before a source existed is still shown', () => {
  const root = makeTempDir('aw-library-source-');
  const older = { achievement: { lang: 'english' }, achievement_source: { gog: true }, steam: { main: '0' } };
  snapshot.write(root, older, [game('10', 'Ten')], {});

  assert.equal(snapshot.read(root, { ...older, achievement_source: { gog: true, greeny: true } }).length, 1);
});
