'use strict';

/*
  REFramework (dinput8.dll and a reframework folder beside an RE Engine exe) copies the game's dlls
  into <exe dir>\_storage_ and makes each one report that copy as its own path. A Goldberg/GBE
  emulator then looks for steam_settings in _storage_, finds none, and records no unlock
  (REFramework #1811; Onimusha: Way of the Sword under VOICES38). The fix copies steam_settings
  there, never moving the original, under the repair journal so Undo takes the copy back out.
*/

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { makeTempDir } = require('../helpers/tempDir');

const app = path.join(__dirname, '..', '..', 'app');
const reframeworkStorage = require(path.join(app, 'util', 'reframeworkStorage.js'));
const repairJournal = require(path.join(app, 'util', 'repairJournal.js'));
const goldberg = require(path.join(app, 'parser', 'goldberg.js'));
const gameHealth = require(path.join(app, 'util', 'gameHealth.js'));

const ACHIEVEMENTS = JSON.stringify([{ name: 'FIRST', displayName: 'First', description: 'First one', hidden: '0', icon: 'images/first.jpg', icongray: '' }]);

function writeSettings(dir) {
  fs.mkdirSync(path.join(dir, 'images'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'achievements.json'), ACHIEVEMENTS);
  fs.writeFileSync(path.join(dir, 'steam_appid.txt'), '2638890');
  fs.writeFileSync(path.join(dir, 'configs.app.ini'), '[app::dlcs]\nunlock_all=1\n');
  fs.writeFileSync(path.join(dir, 'configs.main.ini'), '[main::general]\nnew_app_ticket=1\ngc_token=1\n');
  fs.writeFileSync(path.join(dir, 'configs.user.ini'), '[user::general]\naccount_name=Player\nlanguage=english\n');
  fs.writeFileSync(path.join(dir, 'images', 'first.jpg'), 'jpg');
  return dir;
}

// An RE Engine game folder: exe, emulator dll and steam_settings at the root, REFramework beside them.
function makeGame({ reframework = true, storage = true, settings = true } = {}) {
  const gameDir = path.join(makeTempDir('aw-reframework-'), 'Onimusha');
  fs.mkdirSync(gameDir, { recursive: true });
  fs.writeFileSync(path.join(gameDir, 'Onimusha.exe'), 'exe');
  fs.writeFileSync(path.join(gameDir, 'steam_api64.dll'), 'emu');
  if (settings) writeSettings(path.join(gameDir, 'steam_settings'));
  if (reframework) {
    fs.writeFileSync(path.join(gameDir, 'dinput8.dll'), 'reframework');
    fs.mkdirSync(path.join(gameDir, 'reframework'));
  }
  if (storage) {
    fs.mkdirSync(path.join(gameDir, '_storage_'));
    fs.writeFileSync(path.join(gameDir, '_storage_', 'steam_api64.dll'), 'emu');
  }
  return { gameDir, settings: path.join(gameDir, 'steam_settings'), storage: path.join(gameDir, '_storage_'), copy: path.join(gameDir, '_storage_', 'steam_settings') };
}

test('no REFramework beside the settings: nothing to report', () => {
  const game = makeGame({ reframework: false });
  assert.equal(reframeworkStorage.inspect(game.settings), null);
});

test('dinput8.dll alone is not REFramework: other mods ship a dinput8.dll too', () => {
  const game = makeGame({ reframework: false });
  fs.writeFileSync(path.join(game.gameDir, 'dinput8.dll'), 'other mod');
  assert.equal(reframeworkStorage.inspect(game.settings), null);
});

test('REFramework with _storage_ but no steam_settings copy is reported missing', () => {
  const game = makeGame();
  const found = reframeworkStorage.inspect(game.settings);
  assert.equal(found.state, 'missing');
  assert.equal(found.target, game.copy);
  assert.equal(found.storageDir, game.storage);
});

test('REFramework before its first launch (no _storage_ yet) is reported as such', () => {
  const game = makeGame({ storage: false });
  assert.equal(reframeworkStorage.inspect(game.settings).state, 'no-storage');
});

test('an up-to-date copy in _storage_ is current', () => {
  const game = makeGame();
  writeSettings(game.copy);
  assert.equal(reframeworkStorage.inspect(game.settings).state, 'current');
});

test('a copy that differs in a file the emulator reads is stale, and names that file', () => {
  const game = makeGame();
  writeSettings(game.copy);
  fs.writeFileSync(path.join(game.copy, 'steam_appid.txt'), '480');
  fs.unlinkSync(path.join(game.copy, 'configs.user.ini'));
  const found = reframeworkStorage.inspect(game.settings);
  assert.equal(found.state, 'stale');
  assert.deepEqual(found.stale.sort(), ['configs.user.ini', 'steam_appid.txt']);
});

test('the log REFramework writes beside the exe marks it too, before its folder exists', () => {
  const game = makeGame({ reframework: false });
  fs.writeFileSync(path.join(game.gameDir, 'dinput8.dll'), 'reframework');
  fs.writeFileSync(path.join(game.gameDir, 're2_framework_log.txt'), 'log');
  assert.equal(reframeworkStorage.inspect(game.settings).state, 'missing');
});

test('the repair copies the whole folder, images included, and leaves the original in place', () => {
  const game = makeGame({ storage: false });
  fs.mkdirSync(path.join(game.settings, '.aw-backups', 'old'), { recursive: true });
  fs.writeFileSync(path.join(game.settings, '.aw-backups', 'old', 'achievements.json'), '[]');
  const result = reframeworkStorage.copySettings({ steamSettings: game.settings });
  assert.equal(result.target, game.copy);
  for (const name of ['achievements.json', 'steam_appid.txt', 'configs.app.ini', 'configs.main.ini', 'configs.user.ini', path.join('images', 'first.jpg')]) {
    assert.equal(fs.readFileSync(path.join(game.copy, name), 'utf8'), fs.readFileSync(path.join(game.settings, name), 'utf8'), name);
  }
  assert.ok(!fs.existsSync(path.join(game.copy, '.aw-backups')), "AW Next's own backups are not the emulator's settings");
  assert.ok(fs.existsSync(path.join(game.settings, 'achievements.json')), 'the original stays');
  assert.equal(reframeworkStorage.inspect(game.settings).state, 'current');
});

test('a stale copy is refreshed, a read-only file in it included', () => {
  const game = makeGame();
  writeSettings(game.copy);
  const appidCopy = path.join(game.copy, 'steam_appid.txt');
  fs.writeFileSync(appidCopy, '480');
  fs.chmodSync(appidCopy, 0o444);
  reframeworkStorage.copySettings({ steamSettings: game.settings });
  assert.equal(fs.readFileSync(appidCopy, 'utf8'), '2638890');
  assert.equal(reframeworkStorage.inspect(game.settings).state, 'current');
});

test('nothing is done when there is no steam_settings to copy', () => {
  const game = makeGame({ settings: false });
  assert.equal(reframeworkStorage.inspect(game.settings), null);
  assert.throws(() => reframeworkStorage.copySettings({ steamSettings: game.settings }), /steam_settings/);
  assert.ok(!fs.existsSync(game.copy));
});

test('undo removes exactly what the copy added, _storage_ included when the repair created it', async () => {
  const game = makeGame({ storage: false });
  const userDataPath = makeTempDir('aw-reframework-undo-');
  const found = reframeworkStorage.inspect(game.settings);
  await repairJournal.record({ userDataPath, appid: '2638890', label: 'copy', roots: reframeworkStorage.journalRoots(found) }, () =>
    reframeworkStorage.copySettings({ steamSettings: game.settings })
  );
  assert.ok(fs.existsSync(path.join(game.copy, 'achievements.json')));
  const undone = repairJournal.undo({ userDataPath, appid: '2638890' });
  assert.deepEqual(undone.skipped, []);
  assert.ok(!fs.existsSync(game.storage), 'the folder the repair created is gone');
  assert.ok(fs.existsSync(path.join(game.settings, 'images', 'first.jpg')), 'the original is untouched');
});

test('undo of a refresh puts the old copy back and keeps the dlls REFramework stored', async () => {
  const game = makeGame();
  writeSettings(game.copy);
  fs.writeFileSync(path.join(game.copy, 'steam_appid.txt'), '480');
  const userDataPath = makeTempDir('aw-reframework-undo-');
  const found = reframeworkStorage.inspect(game.settings);
  await repairJournal.record({ userDataPath, appid: '2638890', label: 'copy', roots: reframeworkStorage.journalRoots(found) }, () =>
    reframeworkStorage.copySettings({ steamSettings: game.settings })
  );
  repairJournal.undo({ userDataPath, appid: '2638890' });
  assert.equal(fs.readFileSync(path.join(game.copy, 'steam_appid.txt'), 'utf8'), '480');
  assert.ok(fs.existsSync(path.join(game.storage, 'steam_api64.dll')));
});

test('the diagnosis reports the hidden settings, and the copy is never taken for the game folder one', () => {
  const missing = makeGame();
  const report = goldberg.diagnose({ gameDir: missing.gameDir, appid: '2638890', schema: null });
  const issue = report.issues.find((entry) => entry.code === 'REFRAMEWORK_HIDES_SETTINGS');
  assert.equal(issue.level, 'warning');
  assert.equal(issue.data.state, 'missing');

  const notYet = makeGame({ storage: false });
  const early = goldberg.diagnose({ gameDir: notYet.gameDir, appid: '2638890', schema: null }).issues.find((entry) => entry.code === 'REFRAMEWORK_HIDES_SETTINGS');
  assert.equal(early.level, 'info', 'before REFramework ran, nothing is lost yet');

  const current = makeGame();
  writeSettings(current.copy);
  assert.equal(goldberg.findSteamSettings(current.gameDir), current.settings);
  const clean = goldberg.diagnose({ gameDir: current.gameDir, appid: '2638890', schema: null });
  assert.equal(clean.steamSettings, current.settings);
  assert.ok(!clean.issues.some((entry) => entry.code === 'REFRAMEWORK_HIDES_SETTINGS'));
});

const signalsFor = (issues) => ({
  appid: 2638890,
  name: 'Onimusha: Way of the Sword',
  gameDir: 'D:\\Games\\Onimusha',
  gameDirExists: true,
  installed: true,
  exe: 'D:\\Games\\Onimusha\\Onimusha.exe',
  exeExists: true,
  emulated: true,
  achievements: { total: 40, unlocked: 0 },
  goldberg: { steamSettings: 'D:\\Games\\Onimusha\\steam_settings', emulator: 'gbe', dllCount: 1, issues },
});

test('Game Health names REFramework as the cause and offers the copy', () => {
  for (const state of ['missing', 'stale']) {
    const report = gameHealth.deriveHealth(signalsFor([{ level: 'warning', code: 'REFRAMEWORK_HIDES_SETTINGS', message: '', data: { state } }]));
    const row = report.checks.find((entry) => entry.id === 'emulator');
    assert.equal(row.level, gameHealth.LEVEL.WARN, state);
    assert.equal(row.params.reframework, state);
    assert.ok(row.actions.includes(gameHealth.ACTION.COPY_REFRAMEWORK_SETTINGS), state);
    assert.equal(report.reason, 'reframework-hides-settings', state);
  }
});

test('before REFramework ran, the row says so without turning orange, and still offers the copy', () => {
  const report = gameHealth.deriveHealth(signalsFor([{ level: 'info', code: 'REFRAMEWORK_HIDES_SETTINGS', message: '', data: { state: 'no-storage' } }]));
  const row = report.checks.find((entry) => entry.id === 'emulator');
  assert.equal(row.level, gameHealth.LEVEL.INFO);
  assert.equal(row.params.reframework, 'no-storage');
  assert.ok(row.actions.includes(gameHealth.ACTION.COPY_REFRAMEWORK_SETTINGS));
  const without = gameHealth.deriveHealth(signalsFor([]));
  assert.equal(report.state, without.state, 'the note changes no state');
  assert.equal(report.reason, without.reason, 'the note is not the explanation');
});

test('no REFramework finding, no copy offered', () => {
  const report = gameHealth.deriveHealth(signalsFor([]));
  assert.ok(!report.actions.includes(gameHealth.ACTION.COPY_REFRAMEWORK_SETTINGS));
});
